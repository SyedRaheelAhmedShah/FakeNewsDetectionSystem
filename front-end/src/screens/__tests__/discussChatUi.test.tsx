/**
 * Discuss chat UI v4 tests: compact language/suggestion chips (no tall
 * ovals), compact pinned header, extra paragraphs removed, Nearby renders.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));
jest.mock('../../services/discussApi', () => ({
  discussChat: jest.fn(async () => ({
    messageId: 'm1',
    answer: 'Because the evidence supports it.',
    language: 'en',
    citations: [],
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
  AREA_PRESETS: [{ id: 'isb', label: 'Islamabad', lat: 33.7, lng: 73.1 }],
  locationFromPreset: (p: any) => ({ areaLabel: p.label, lat: p.lat, lng: p.lng }),
  requestLocationPermission: jest.fn(async () => 'denied'),
}));

import DiscussScreen from '../discuss/DiscussScreen';
import { discussChat } from '../../services/discussApi';
import auth from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history, { restoreHistory } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';
import type { Analysis } from '../../types';

const mockDiscussChat = discussChat as jest.Mock;

const ANALYSIS = {
  id: 'r1',
  text: 'Pope Leo laments darkness of wars - The Guardian',
  score: 0.9,
  verdict: 'Likely Real',
  signals: {},
  phrases: [],
  sources: [],
  ts: Date.now(),
  status: 'verified',
  explanation:
    'Summary from backend history. Open this report to load its evidence and explanation.',
  confidence: 0.9,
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

function chipByLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
  return renderer.root.findAll(
    node =>
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onPress === 'function',
  )[0];
}

describe('Discuss chat UI v4', () => {
  beforeEach(() => mockDiscussChat.mockClear());

  it('language chips are compact fixed-height, extra paragraphs gone', async () => {
    const renderer = await renderDiscuss();
    for (const label of ['Auto', 'English', 'Roman Urdu', 'Español']) {
      const chip = chipByLabel(renderer, label);
      expect(chip).toBeTruthy();
      const style = StyleSheet.flatten(
        typeof chip!.props.style === 'function'
          ? chip!.props.style({ pressed: false })
          : chip!.props.style,
      );
      expect(style.height).toBe(34);
      expect(style.alignSelf).toBe('center');
    }
    const text = allText(renderer);
    expect(text).not.toContain('Auto-detect: write in');
    expect(text).not.toContain('Summary from backend history');
    expect(text).not.toContain('0 evidence sources');
    expect(text).toContain('Likely Real');
    expect(text).toContain('Pope Leo laments');
    expect(text).toContain('Ask about this report.');
  });

  it('suggested question chip sends the question', async () => {
    const renderer = await renderDiscuss();
    const chip = chipByLabel(renderer, 'Why this verdict?');
    expect(chip).toBeTruthy();
    await act(async () => {
      chip!.props.onPress();
    });
    expect(mockDiscussChat).toHaveBeenCalledWith(
      'r1',
      'Why this verdict?',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    expect(allText(renderer)).toContain('Because the evidence supports it.');
  });

  it('Nearby tab renders compact radius chips and vote card', async () => {
    const renderer = await renderDiscuss();
    const nearby = renderer.root.findAll(
      node =>
        node.props?.accessibilityLabel === 'Nearby' &&
        typeof node.props?.onPress === 'function',
    )[0];
    expect(nearby).toBeTruthy();
    await act(async () => {
      nearby!.props.onPress();
    });
    const radius = chipByLabel(renderer, '10 km');
    expect(radius).toBeTruthy();
    const style = StyleSheet.flatten(
      typeof radius!.props.style === 'function'
        ? radius!.props.style({ pressed: false })
        : radius!.props.style,
    );
    expect(style.height).toBe(34);
    const text = allText(renderer);
    expect(text).toContain('Community opinion');
    expect(text).not.toContain('What do people nearby think?');
    expect(text).not.toContain('Recent reports');
  });
});
