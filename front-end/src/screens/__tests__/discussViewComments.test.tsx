/**
 * Discuss v8 tests: viewing the actual Nearby comments.
 * Syed's screenshot showed "1 nearby comment" in both accounts but no
 * visible comment: the big Community opinion card + sort control were
 * fixed above the flex:1 list and squeezed it to near-zero height.
 * - The actual comment (name, area, text) renders in the list.
 * - Tapping the "1 nearby comment" chip scrolls to the first comment.
 * - Compact vote card still shows percentages, vote count and note.
 */
import React from 'react';
import { FlatList, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

const mockComment = {
  id: 'c1', reportId: 'r1', parentId: null, authorName: 'Ali',
  isOwn: false, text: 'Jinnah sahab pehle governor general thay, sahi khabar hai.',
  language: 'ur-Latn', createdAt: new Date().toISOString(), distanceKm: 0,
  areaLabel: 'Rawalpindi', likeCount: 2, likedByMe: false, replyCount: 0,
  replies: [], citesSource: false, status: 'visible',
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));

jest.mock('../../services/discussApi', () => ({
  discussChat: jest.fn(async () => ({
    messageId: 'm1', answer: 'Answer.', language: 'en', citations: [],
  })),
  sendChatFeedback: jest.fn(async () => undefined),
  getNearbyComments: jest.fn(async () => [mockComment]),
  getNearbySummary: jest.fn(async () => ({ commentCount: 1 })),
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
    real: 1, fake: 0, unsure: 0, total: 1, myVote: 'real',
  })),
  getMyReputation: jest.fn(async () => ({ points: 15, badges: ['First comment'] })),
  reputationLevel: () => ({ title: 'Newcomer' }),
  votePercentages: () => ({ real: 100, fake: 0, unsure: 0 }),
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
import auth from '../../store/slices/authSlice';
import settings, { setCity } from '../../store/slices/settingsSlice';
import history, { restoreHistory } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';
import type { Analysis } from '../../types';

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
  // Let the comments load resolve.
  await act(async () => undefined);
  return renderer;
}

async function close(renderer: TestRenderer.ReactTestRenderer) {
  await act(async () => {
    renderer.unmount();
  });
}

describe('Discuss v8 view actual comments', () => {
  it('actual comment renders with name, area and text', async () => {
    const renderer = await renderNearby();
    const text = allText(renderer);
    expect(text).toContain('1 nearby comment');
    expect(text).toContain('Ali');
    expect(text).toContain('Rawalpindi');
    expect(text).toContain('Jinnah sahab pehle governor general thay');
    // Comment lives inside the scrollable list, not fixed chrome.
    const list = renderer.root.findByProps({ testID: 'nearby-comments-list' });
    expect(list.props.data).toHaveLength(1);
    expect(list.props.data[0].id).toBe('c1');
    await close(renderer);
  });

  it('tapping the count chip scrolls to the first comment', async () => {
    const renderer = await renderNearby();
    const listNode = renderer.root.findAllByType(FlatList)
      .find(node => node.props.testID === 'nearby-comments-list')!;
    const instance = listNode.instance as any;
    instance.scrollToIndex = jest.fn();
    const chip = pressable(renderer, '1 nearby comment');
    expect(chip).toBeTruthy();
    await act(async () => {
      chip!.props.onPress();
    });
    expect(instance.scrollToIndex).toHaveBeenCalledWith(
      expect.objectContaining({ index: 0, animated: true }),
    );
    await close(renderer);
  });

  it('compact vote card keeps percentages, count and note; sort chips present', async () => {
    const renderer = await renderNearby();
    const text = allText(renderer);
    expect(text).toContain('Community opinion');
    expect(text).toContain('Real 100%');
    expect(text).toContain('Fake 0%');
    expect(text).toContain('1 vote');
    expect(text).toContain('Community opinion does not change the verdict.');
    expect(pressable(renderer, 'Newest')).toBeTruthy();
    expect(pressable(renderer, 'Most liked')).toBeTruthy();
    await close(renderer);
  });
});
