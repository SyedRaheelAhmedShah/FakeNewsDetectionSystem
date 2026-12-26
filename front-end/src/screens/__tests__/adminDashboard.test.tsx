/**
 * Admin Dashboard tests: Admin sees real overview numbers on Home,
 * User/Guest never see the dashboard, role switching keeps hooks stable.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: () => undefined,
  useRoute: () => ({ params: undefined }),
}));
jest.mock('../../services/backend', () => ({
  getHealth: jest.fn(),
  verifyText: jest.fn(),
  verifyUrl: jest.fn(),
  verifyFile: jest.fn(),
}));
jest.mock('../../services/authTokens', () => ({
  getAccessToken: () => null,
}));
jest.mock('../../services/authService', () => ({
  fetchAdminOverview: jest.fn(),
}));
jest.mock('../../components/common/sections', () => {
  const ReactLocal = require('react');
  const { Text: TextLocal, View: ViewLocal } = require('react-native');
  return {
    SectionCard: ({ title, subtitle, action, children }: any) =>
      ReactLocal.createElement(
        ViewLocal,
        null,
        ReactLocal.createElement(TextLocal, null, title),
        subtitle ? ReactLocal.createElement(TextLocal, null, subtitle) : null,
        action,
        children,
      ),
    HeadlineItem: () => null,
    StatGrid: ({ children }: any) => ReactLocal.createElement(ViewLocal, null, children),
    StatTile: ({ label, value, hint }: any) =>
      ReactLocal.createElement(
        TextLocal,
        null,
        `${label}: ${value}${hint ? ` (${hint})` : ''}`,
      ),
    relativeTime: () => 'now',
    errorMessage: (e: unknown) => String((e as Error)?.message ?? e),
    useHeadlines: () => ({ data: [], loading: false, error: null, refresh: jest.fn(async () => undefined) }),
    useHealth: (enabled = true) => ({
      data: enabled
        ? { status: 'ok', modelAvailable: true, searchConfigured: true, providers: { newsapi: true } }
        : null,
      loading: false,
      error: null,
      refresh: jest.fn(async () => undefined),
    }),
  };
});

import HomeScreen from '../home/HomeScreen';
import { fetchAdminOverview } from '../../services/authService';
import auth, { enterGuest, loginSuccess } from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';

const mockOverview = fetchAdminOverview as jest.Mock;

const OVERVIEW = {
  users: 12,
  admins: 1,
  reports: 30,
  totalUsers: 12,
  normalUsers: 11,
  activeToday: 3,
  activeUsers7d: 8,
  activeUsers30d: 10,
  newUsers7d: 4,
  guestDevices: 5,
  guestSearches: 9,
  totalReports: 30,
  reportsToday: 2,
  reports7d: 14,
  verdicts: { real: 10, fake: 12, unverified: 8 },
  recentUsers: [
    {
      displayName: 'Ali',
      email: 'ali@example.com',
      role: 'user',
      createdAt: '2026-12-25T10:00:00Z',
      lastLoginAt: '2026-12-26T09:00:00Z',
    },
  ],
  recentReports: [
    { preview: 'A checked claim', verdict: 'LIKELY_FALSE', createdAt: '2026-12-26T09:30:00Z' },
  ],
};

function makeStore() {
  return configureStore({ reducer: { auth, settings, history, chat } });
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

async function renderHome(role: 'guest' | 'user' | 'admin') {
  const store = makeStore();
  if (role === 'guest') store.dispatch(enterGuest());
  else store.dispatch(loginSuccess({ name: role, email: `${role}@example.com`, role }));
  const navigation = { navigate: jest.fn(), setOptions: jest.fn(), addListener: jest.fn(() => jest.fn()) };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        <HomeScreen navigation={navigation as never} route={{ key: 'Home', name: 'Home' } as never} />
      </Provider>,
    );
  });
  return { store, renderer, text: allText(renderer) };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOverview.mockResolvedValue(OVERVIEW);
});

describe('Admin Dashboard on Home', () => {
  it('admin sees dashboard with user, activity and report numbers', async () => {
    const { renderer, text } = await renderHome('admin');
    expect(mockOverview).toHaveBeenCalled();
    expect(text).toContain('App users');
    expect(text).not.toContain('Only Admin can see this.');
    expect(text).not.toContain('Recent reports');
    expect(text).toContain('Total users: 12');
    expect(text).toContain('Active users (7 days): 8');
    expect(text).toContain('Active today: 3');
    expect(text).toContain('New users (7 days): 4');
    expect(text).toContain('Guest searches: 9');
    expect(text).toContain('Total reports: 30');
    expect(text).toContain('Reports today: 2');
    expect(text).toContain('Recent users');
    expect(text).toContain('ali@example.com');
    expect(text).toContain('Backend status');
    renderer.unmount();
  });

  it.each(['guest', 'user'] as const)('%s does not see the dashboard', async role => {
    const { renderer, text } = await renderHome(role);
    expect(mockOverview).not.toHaveBeenCalled();
    expect(text).not.toContain('App users');
    expect(text).not.toContain('Total users');
    expect(text).not.toContain('Backend status');
    expect(text).toContain('Your reports');
    renderer.unmount();
  });

  it('old backend without new fields shows dashes, not invented numbers', async () => {
    mockOverview.mockResolvedValue({
      ...OVERVIEW,
      totalUsers: null,
      activeUsers7d: null,
      verdicts: null,
      recentUsers: [],
      recentReports: [],
    });
    const { renderer, text } = await renderHome('admin');
    expect(text).toContain('Total users: 12'); // old users key still works
    expect(text).toContain('Active users (7 days): —');
    expect(text).toContain('Verdict breakdown needs the updated backend.');
    renderer.unmount();
  });

  it('backend error shows an honest message, no fake numbers', async () => {
    mockOverview.mockRejectedValue(new Error('Network Error'));
    const { renderer, text } = await renderHome('admin');
    expect(text).toContain('App users');
    expect(text).toContain('Admin numbers unavailable');
    expect(text).not.toContain('Total users:');
    renderer.unmount();
  });

  it('switching user to admin to user on the same Home keeps hooks stable', async () => {
    const { store, renderer } = await renderHome('user');
    expect(allText(renderer)).not.toContain('App users');
    await act(async () => {
      store.dispatch(loginSuccess({ name: 'Admin', email: 'admin@example.com', role: 'admin' }));
    });
    expect(allText(renderer)).toContain('App users');
    expect(allText(renderer)).toContain('Total users: 12');
    await act(async () => {
      store.dispatch(loginSuccess({ name: 'User', email: 'user@example.com', role: 'user' }));
    });
    expect(allText(renderer)).not.toContain('App users');
    renderer.unmount();
  });
});
