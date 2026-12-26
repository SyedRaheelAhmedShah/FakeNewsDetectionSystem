/**
 * Discuss v6 tests: comment about the news.
 * - No area selected: one short "Select your area to comment" line,
 *   area chips visible at the top, no dead/hidden comment box.
 * - Area selected: clear "Comment about this news…" box + Post button;
 *   posting calls the API with the report id + selected area and the
 *   new comment shows immediately.
 * - Selected area is remembered, so the next news opens ready to comment.
 */
import React from 'react';
import { Text, TextInput } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));

jest.mock('../../services/discussApi', () => ({
  discussChat: jest.fn(async () => ({
    messageId: 'm1', answer: 'Answer.', language: 'en', citations: [],
  })),
  sendChatFeedback: jest.fn(async () => undefined),
  getNearbyComments: jest.fn(async () => []),
  getNearbySummary: jest.fn(async () => null),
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
    { id: 'isb', label: 'Islamabad', lat: 33.73, lng: 73.09 },
    { id: 'lhr', label: 'Lahore', lat: 31.55, lng: 74.34 },
  ],
  locationFromPreset: (p: any) => ({
    areaLabel: p.label, lat: p.lat, lng: p.lng, source: 'manual-area',
  }),
}));

import DiscussScreen from '../discuss/DiscussScreen';
import { postComment } from '../../services/discussApi';
import auth from '../../store/slices/authSlice';
import settings, { setCity } from '../../store/slices/settingsSlice';
import history, { restoreHistory } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';
import type { Analysis } from '../../types';

const mockPost = postComment as jest.Mock;

const ANALYSIS = {
  id: 'r1', text: 'Headline', score: 0.9, verdict: 'Likely Real',
  signals: {}, phrases: [], sources: [], ts: Date.now(),
  status: 'verified', explanation: '', confidence: 0.9,
} as unknown as Analysis;

function makeStore() {
  const store = configureStore({ reducer: { auth, settings, history, chat } });
  store.dispatch(
    restoreHistory({ items: [ANALYSIS], bookmarkIds: [], draft: '', category: 'All' }),
  );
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

function commentInput(renderer: TestRenderer.ReactTestRenderer) {
  return renderer.root
    .findAllByType(TextInput)
    .find(node => node.props.accessibilityLabel === 'Comment about this news');
}

async function renderNearby(store = makeStore()) {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        <DiscussScreen resultId="r1" />
      </Provider>,
    );
  });
  await act(async () => {
    pressable(renderer, 'Nearby')!.props.onPress();
  });
  return renderer;
}

describe('Discuss v6 comment about the news', () => {
  beforeEach(() => {
    mockPost.mockReset();
  });

  it('no area: select-area line and area chips, no comment box', async () => {
    const renderer = await renderNearby();
    expect(pressable(renderer, 'Select your area to comment')).toBeTruthy();
    expect(allText(renderer)).toContain('Select your area to comment');
    expect(pressable(renderer, 'Islamabad')).toBeTruthy();
    expect(pressable(renderer, 'Lahore')).toBeTruthy();
    expect(commentInput(renderer)).toBeUndefined();
    // Tapping the line keeps the area selector in front of the user.
    await act(async () => {
      pressable(renderer, 'Select your area to comment')!.props.onPress();
    });
    expect(pressable(renderer, 'Islamabad')).toBeTruthy();
  });

  it('area selected: comment box + Post, posting shows the comment', async () => {
    mockPost.mockResolvedValue({
      id: 'c9', reportId: 'r1', parentId: null, authorName: 'VeriCheck user',
      isOwn: true, text: 'Ye khabar hamare area mein bhi hai', language: 'ur-Latn',
      createdAt: new Date().toISOString(), distanceKm: 0,
      areaLabel: 'Islamabad', likeCount: 0, likedByMe: false, replyCount: 0,
      replies: [], citesSource: false, status: 'visible',
    });
    const renderer = await renderNearby();
    await act(async () => {
      pressable(renderer, 'Islamabad')!.props.onPress();
    });
    const input = commentInput(renderer);
    expect(input).toBeTruthy();
    expect(input!.props.placeholder).toContain('Comment about this news');
    expect(pressable(renderer, 'Post comment')).toBeTruthy();
    expect(allText(renderer)).toContain('Post');

    await act(async () => {
      input!.props.onChangeText('Ye khabar hamare area mein bhi hai');
    });
    await act(async () => {
      pressable(renderer, 'Post comment')!.props.onPress();
    });

    expect(mockPost).toHaveBeenCalledTimes(1);
    const [reportId, inputArg] = mockPost.mock.calls[0];
    expect(reportId).toBe('r1');
    expect(inputArg.text).toBe('Ye khabar hamare area mein bhi hai');
    expect(inputArg.location.areaLabel).toBe('Islamabad');
    expect(allText(renderer)).toContain('Ye khabar hamare area mein bhi hai');
  });

  it('remembered area opens Nearby ready to comment', async () => {
    const store = makeStore();
    store.dispatch(setCity('Lahore'));
    const renderer = await renderNearby(store);
    expect(commentInput(renderer)).toBeTruthy();
    expect(pressable(renderer, 'Select your area to comment')).toBeUndefined();
    expect(allText(renderer)).toContain('Within 10 km of Lahore');
  });
});
