/**
 * Discuss v5 tests: Nearby near-real-time polling (5s, stops on tab
 * switch, no duplicates) and clearly visible chat composer.
 */
import React from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));

const comment = (id: string, text: string) => ({
  id, reportId: 'r1', parentId: null, authorName: 'Ayesha', isOwn: false,
  text, language: 'en', createdAt: new Date().toISOString(), distanceKm: 2,
  areaLabel: 'Islamabad', likeCount: 0, likedByMe: false, replyCount: 0,
  replies: [], citesSource: false, status: 'visible',
});

jest.mock('../../services/discussApi', () => ({
  discussChat: jest.fn(async () => ({
    messageId: 'm1', answer: 'Answer.', language: 'en', citations: [],
  })),
  sendChatFeedback: jest.fn(async () => undefined),
  getNearbyComments: jest.fn(),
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
  AREA_PRESETS: [{ id: 'isb', label: 'Islamabad', lat: 33.7, lng: 73.1 }],
  locationFromPreset: (p: any) => ({ areaLabel: p.label, lat: p.lat, lng: p.lng }),
  requestLocationPermission: jest.fn(async () => 'denied'),
}));

import DiscussScreen from '../discuss/DiscussScreen';
import { getNearbyComments } from '../../services/discussApi';
import auth from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history, { restoreHistory } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';
import type { Analysis } from '../../types';

const mockNearby = getNearbyComments as jest.Mock;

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

async function renderDiscuss() {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={makeStore()}>
        <DiscussScreen resultId="r1" />
      </Provider>,
    );
  });
  return renderer;
}

describe('Discuss v5 nearby realtime + composer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNearby.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('composer is clearly visible above the bottom edge', async () => {
    const renderer = await renderDiscuss();
    const input = renderer.root.findAllByType(TextInput)[0];
    expect(input).toBeTruthy();
    expect(input.props.placeholder).toContain('Ask a question');
    expect(input.props.placeholderTextColor).toBeTruthy();
    const style = StyleSheet.flatten(input.props.style);
    expect(style.borderWidth).toBeGreaterThanOrEqual(1.5);
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    expect(style.backgroundColor).toBeTruthy();
    const bar = renderer.root.findByProps({ testID: 'chat-composer-bar' });
    const barStyle = StyleSheet.flatten(bar.props.style);
    expect(barStyle.paddingBottom).toBeGreaterThanOrEqual(12);
    expect(barStyle.backgroundColor).toBeTruthy();
    expect(barStyle.borderTopWidth).toBe(1);
  });

  it('nearby polls every 5s, shows new comment once, stops on tab switch', async () => {
    mockNearby
      .mockResolvedValueOnce([comment('c1', 'First comment')])
      .mockResolvedValue([
        comment('c2', 'New live comment'),
        comment('c1', 'First comment'),
      ]);
    const renderer = await renderDiscuss();
    await act(async () => {
      pressable(renderer, 'Nearby')!.props.onPress();
    });
    // Pick approximate area -> first load.
    const preset = renderer.root.findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        node.props?.accessibilityLabel === 'Islamabad',
    )[0];
    expect(preset).toBeTruthy();
    await act(async () => {
      preset!.props.onPress();
    });
    expect(allText(renderer)).toContain('First comment');
    expect(allText(renderer)).not.toContain('New live comment');
    const callsAfterLoad = mockNearby.mock.calls.length;

    // 5 seconds later the poll brings the new comment, no manual refresh.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(mockNearby.mock.calls.length).toBeGreaterThan(callsAfterLoad);
    const text = allText(renderer);
    expect(text).toContain('New live comment');
    expect(text.split('New live comment').length - 1).toBe(1);

    // Another poll with the same list does not duplicate.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(allText(renderer).split('New live comment').length - 1).toBe(1);

    // Switching back to AI Chat stops polling.
    await act(async () => {
      pressable(renderer, 'AI Chat')!.props.onPress();
    });
    const callsAfterSwitch = mockNearby.mock.calls.length;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(20000);
    });
    expect(mockNearby.mock.calls.length).toBe(callsAfterSwitch);
  });
});
