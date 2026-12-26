/**
 * Discuss v10 tests: all accounts' comments on the same news show.
 * - Comments from three different authors all render, count matches.
 * - After posting, the list refetches from the server so another
 *   account's comment shows too, not only the optimistic own comment.
 */
import React from 'react';
import { Text, TextInput } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

const mk = (id: string, authorName: string, text: string) => ({
  id, reportId: 'r1', parentId: null, authorName, isOwn: false, text,
  language: 'en', createdAt: new Date().toISOString(), distanceKm: 0,
  areaLabel: 'Rawalpindi', likeCount: 0, likedByMe: false, replyCount: 0,
  replies: [], citesSource: false, status: 'visible',
});
const mockThree = [
  mk('c1', 'Ayesha', 'comment from account 1'),
  mk('c2', 'Bilal', 'comment from account 2'),
  mk('c3', 'Chen', 'comment from account 3'),
];

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));

jest.mock('../../services/discussApi', () => ({
  discussChat: jest.fn(async () => ({
    messageId: 'm1', answer: 'Answer.', language: 'en', citations: [],
  })),
  sendChatFeedback: jest.fn(async () => undefined),
  getNearbyComments: jest.fn(async () => mockThree),
  getNearbySummary: jest.fn(async () => ({ commentCount: 3 })),
  postComment: jest.fn(),
  postReply: jest.fn(),
  likeComment: jest.fn(),
  reportComment: jest.fn(),
  deleteComment: jest.fn(),
  translateText: jest.fn(),
}));
jest.mock('../../services/featuresApi', () => ({
  castVote: jest.fn(),
  getCommunityVote: jest.fn(async () => ({
    real: 0, fake: 0, unsure: 0, total: 0, myVote: null,
  })),
  getMyReputation: jest.fn(async () => ({ points: 0, badges: [] })),
  reputationLevel: () => null,
  votePercentages: () => ({ real: 0, fake: 0, unsure: 0 }),
}));
jest.mock('../../services/voice', () => ({
  speak: jest.fn(async () => undefined),
  startListening: jest.fn(async () => ''),
}));
jest.mock('../../services/location', () => ({
  AREA_PRESETS: [
    { id: 'rwp', label: 'Rawalpindi', lat: 33.6, lng: 73.04 },
    { id: 'isb', label: 'Islamabad', lat: 33.73, lng: 73.09 },
  ],
  locationFromPreset: (p: any) => ({
    areaLabel: p.label, lat: p.lat, lng: p.lng, source: 'manual-area',
  }),
}));

import DiscussScreen from '../discuss/DiscussScreen';
import { getNearbyComments, postComment } from '../../services/discussApi';
import auth from '../../store/slices/authSlice';
import settings, { setCity } from '../../store/slices/settingsSlice';
import history, { restoreHistory } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';
import type { Analysis } from '../../types';

const mockGet = getNearbyComments as jest.Mock;
const mockPost = postComment as jest.Mock;

const ANALYSIS = {
  id: 'r1',
  text: 'Muhammad ali jinnah first governor general of pakistan',
  score: 0.9, verdict: 'Likely Real',
  signals: {}, phrases: [], sources: [], ts: Date.now(),
  status: 'verified', explanation: '', confidence: 0.9,
} as unknown as Analysis;

function makeStore() {
  const store = configureStore({ reducer: { auth, settings, history, chat } });
  store.dispatch(
    restoreHistory({ items: [ANALYSIS], bookmarkIds: [], draft: '', category: 'All' }),
  );
  store.dispatch(setCity('Rawalpindi'));
  return store;
}

function allText(renderer: TestRenderer.ReactTestRenderer): string {
  return renderer.root
    .findAllByType(Text)
    .map(node => {
      const walk = (value: unknown): string =>
        Array.isArray(value) ? value.map(walk).join(' ') : value == null ? '' : String(value);
      return walk(node.props.children);
    })
    .join(' ');
}

function pressable(renderer: TestRenderer.ReactTestRenderer, label: string) {
  return renderer.root.findAll(
    node =>
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onPress === 'function',
  )[0];
}

async function renderNearby() {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={makeStore()}>
        <DiscussScreen resultId="r1" />
      </Provider>,
    );
  });
  await act(async () => {
    pressable(renderer, 'Nearby')!.props.onPress();
  });
  await act(async () => undefined);
  return renderer;
}

describe('Discuss v10 all accounts comments', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('comments from all three authors render with matching count', async () => {
    mockGet.mockResolvedValue(mockThree);
    const renderer = await renderNearby();
    const text = allText(renderer);
    expect(text).toContain('3 nearby comments');
    for (const c of mockThree) {
      expect(text).toContain(c.authorName);
      expect(text).toContain(c.text);
    }
    await act(async () => renderer.unmount());
  });

  it('posting refetches so another account comment shows too', async () => {
    const own = mk('c9', 'Me', 'my new comment');
    mockGet
      .mockResolvedValueOnce([mockThree[1]]) // Bilal already commented
      .mockResolvedValue([own, mockThree[1]]); // server truth after post
    mockPost.mockResolvedValue(own);
    const renderer = await renderNearby();
    const input = renderer.root.findAllByType(TextInput)
      .find(n => String(n.props.placeholder ?? '').includes('Comment about'));
    expect(input).toBeTruthy();
    await act(async () => {
      input!.props.onChangeText('my new comment');
    });
    const post = pressable(renderer, 'Post comment') ?? pressable(renderer, 'Post');
    expect(post).toBeTruthy();
    await act(async () => {
      post!.props.onPress();
    });
    await act(async () => undefined);
    expect(mockPost).toHaveBeenCalled();
    expect(mockGet.mock.calls.length).toBeGreaterThanOrEqual(2);
    const text = allText(renderer);
    expect(text).toContain('my new comment');
    expect(text).toContain('comment from account 2');
    await act(async () => renderer.unmount());
  });
});
