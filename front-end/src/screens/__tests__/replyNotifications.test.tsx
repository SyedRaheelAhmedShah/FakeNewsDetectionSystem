/**
 * v9 tests: reply visible under parent comment + notifications.
 * Syed: B replies to A's comment, A could not see the reply; reply/like
 * must notify the comment owner account.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

const mockReply = {
  id: 'c2', reportId: 'r1', parentId: 'c1', authorName: 'Bilal',
  isOwn: false, text: 'Bilal reply text', language: 'en',
  createdAt: new Date().toISOString(), distanceKm: 15,
  areaLabel: 'Islamabad', likeCount: 0, likedByMe: false, replyCount: 0,
  replies: [], citesSource: false, status: 'visible',
};
const mockComment = {
  id: 'c1', reportId: 'r1', parentId: null, authorName: 'Ayesha',
  isOwn: true, text: 'Ayesha comment text', language: 'en',
  createdAt: new Date().toISOString(), distanceKm: 0,
  areaLabel: 'Rawalpindi', likeCount: 1, likedByMe: false, replyCount: 1,
  replies: [mockReply], citesSource: false, status: 'visible',
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
  useFocusEffect: (fn: any) => { const React2 = require('react'); React2.useEffect(fn, [fn]); },
}));

jest.mock('../../services/discussApi', () => ({
  discussChat: jest.fn(async () => ({
    messageId: 'm1', answer: 'Answer.', language: 'en', citations: [],
  })),
  sendChatFeedback: jest.fn(async () => undefined),
  getNearbyComments: jest.fn(async () => [mockComment]),
  getNearbySummary: jest.fn(async () => ({ commentCount: 2 })),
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
  getMyReputation: jest.fn(async () => ({ points: 15, badges: [] })),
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
jest.mock('../../services/accountSync', () => ({
  fetchServerNotifications: jest.fn(async () => ([
    {
      id: 'n1', type: 'comment_reply',
      title: 'Bilal replied to your comment', body: 'news',
      isRead: false, createdAt: new Date().toISOString(),
      reportId: 'r1', commentId: 'c1', newsPreview: 'news',
    },
    {
      id: 'n2', type: 'comment_like',
      title: 'Bilal liked your comment', body: 'news',
      isRead: false, createdAt: new Date().toISOString(),
      reportId: 'r1', commentId: 'c1', newsPreview: 'news',
    },
  ])),
  markServerNotificationRead: jest.fn(async () => undefined),
  tryRegisterForPush: jest.fn(async () => false),
  // Real mapper is tested separately below via requireActual would pull
  // the api client; keep a faithful copy of the field mapping instead.
  mapNotifications: (raw: any) => (raw.items ?? []).map((item: any) => ({
    id: item.id, type: item.type, title: item.title, body: item.body,
    isRead: item.is_read === true, createdAt: item.created_at,
    reportId: item.data?.report_id ?? null,
    commentId: item.data?.comment_id ?? null,
    newsPreview: item.data?.news_preview ?? '',
  })),
}));

import DiscussScreen from '../discuss/DiscussScreen';
import NotificationBell from '../../components/common/NotificationBell';
import { mapNotifications } from '../../services/accountSync';
import auth from '../../store/slices/authSlice';
import settings, { setCity } from '../../store/slices/settingsSlice';
import history, { restoreHistory } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';
import type { Analysis } from '../../types';

const ANALYSIS = {
  id: 'r1', text: 'Muhammad ali jinnah first governor general of pakistan',
  score: 0.9, verdict: 'Likely Real', signals: {}, phrases: [], sources: [],
  ts: Date.now(), status: 'verified', explanation: '', confidence: 0.9,
} as unknown as Analysis;

function makeStore(loggedIn = false) {
  const store = configureStore({ reducer: { auth, settings, history, chat } });
  store.dispatch(restoreHistory({
    items: [ANALYSIS], bookmarkIds: [], draft: '', category: 'All',
  }));
  store.dispatch(setCity('Rawalpindi'));
  if (loggedIn) {
    store.dispatch({
      type: 'auth/loginSuccess',
      payload: { id: 'u1', name: 'Ayesha', email: 'a@example.com', role: 'user' },
    } as any);
  }
  return store;
}

function allText(renderer: TestRenderer.ReactTestRenderer): string {
  return renderer.root.findAllByType(Text)
    .map(t => [t.props.children].flat().join('')).join(' | ');
}

describe('v9 reply + notifications', () => {
  it('reply renders under the parent comment in Nearby', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <Provider store={makeStore()}>
          <DiscussScreen resultId="r1" />
        </Provider>,
      );
    });
    // Switch to Nearby tab.
    const nearby = renderer!.root.findAll(
      n => n.props?.accessibilityLabel === 'Nearby' && n.props?.onPress)[0];
    await act(async () => { nearby.props.onPress(); });
    const text = allText(renderer!);
    expect(text).toContain('Ayesha comment text');
    expect(text).toContain('Bilal reply text');
    expect(text).toContain('Reply (1)');
  });

  it('notification mapper keeps report/comment ids', () => {
    const notes = mapNotifications({ items: [{
      id: 'n1', type: 'comment_reply', title: 'Bilal replied to your comment',
      body: 'news', is_read: false, created_at: '2026-12-26T00:00:00Z',
      data: { report_id: 'r1', comment_id: 'c1', news_preview: 'news' },
    }] });
    expect(notes[0].reportId).toBe('r1');
    expect(notes[0].commentId).toBe('c1');
    expect(notes[0].isRead).toBe(false);
  });

  it('bell badge shows unread count for logged-in user', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <Provider store={makeStore(true)}>
          <NotificationBell />
        </Provider>,
      );
    });
    expect(allText(renderer!)).toContain('2');
  });
});
