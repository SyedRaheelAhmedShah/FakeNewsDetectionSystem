/**
 * Home/Verify UI tests: server status dot, Guest/User layout,
 * compact category button, offline message, Admin unchanged.
 */
import React from 'react';
import { Alert, Text, View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: (globalThis as any).__rootNavigate }),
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
// Admin Dashboard numbers: mocked so Home tests never hit the network.
jest.mock('../../services/authService', () => ({
  fetchAdminOverview: jest.fn(async () => ({
    users: 2, admins: 1, reports: 3,
    totalUsers: 2, normalUsers: 1, activeToday: 1, activeUsers7d: 1,
    activeUsers30d: 2, newUsers7d: 1, guestDevices: 0, guestSearches: 0,
    totalReports: 3, reportsToday: 1, reports7d: 3,
    verdicts: { real: 1, fake: 1, unverified: 1 },
    recentUsers: [], recentReports: [],
  })),
}));
jest.mock('../../components/common/AttachmentPicker', () => () => null);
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
    StatTile: ({ label, value }: any) =>
      ReactLocal.createElement(TextLocal, null, `${label}: ${value}`),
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
import ScannerScreen from '../scanner/ScannerScreen';
import { ServerStatusDot } from '../../components/common/ServerStatusDot';
import { getHealth, verifyText } from '../../services/backend';
import { getGuestSearchesUsed } from '../../services/guest';
import { isOfflineError, serverStatusFromCheck } from '../../services/serverStatus';
import { verifyText as verifyClaim } from '../../services/verificationService';
import auth, { enterGuest, loginSuccess } from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history, { setDraft } from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';

const rootNavigate = jest.fn();
(globalThis as any).__rootNavigate = rootNavigate;
const mockHealth = getHealth as jest.Mock;
const mockVerify = verifyText as jest.Mock;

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

function pressByLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
  const node = renderer.root.findAll(n => n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function')[0];
  if (!node) throw new Error(`No pressable with label ${label}`);
  return node;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('server status logic', () => {
  it('maps checks to green, yellow and red states', () => {
    expect(serverStatusFromCheck({ ok: true, ms: 300 })).toBe('available');
    expect(serverStatusFromCheck({ ok: true, ms: 4000 })).toBe('busy');
    expect(serverStatusFromCheck({ ok: true, checking: true })).toBe('busy');
    expect(serverStatusFromCheck({ ok: false })).toBe('down');
  });

  it('dot is green when available and tap shows the message', async () => {
    mockHealth.mockResolvedValue({ status: 'ok' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<ServerStatusDot />);
    });
    const dot = renderer.root.findByProps({ testID: 'server-status-dot' });
    expect(dot.props.accessibilityLabel).toBe('Server status: available');
    const circle = renderer.root.findAllByType(View).find(v => v.props.style?.backgroundColor);
    expect(circle?.props.style.backgroundColor).toBe('#1FA855');
    await act(async () => dot.props.onPress());
    expect(alert).toHaveBeenCalledWith('Server', 'Server is available.');
    renderer.unmount();
  });

  it('dot is red when the server is down', async () => {
    mockHealth.mockRejectedValue(new Error('Network Error'));
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<ServerStatusDot />);
    });
    expect(renderer.root.findByProps({ testID: 'server-status-dot' }).props.accessibilityLabel)
      .toBe('Server status: down');
    renderer.unmount();
  });
});

describe('home Guest/User layout', () => {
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
    return { renderer, navigation, text: allText(renderer) };
  }

  it.each(['guest', 'user'] as const)('%s: simple home, reports before verify, explore buttons', async role => {
    const { renderer, navigation, text } = await renderHome(role);
    expect(text).not.toContain('Evidence-based fact checking');
    expect(text).not.toContain('Check a claim before you share it');
    expect(text).not.toMatch(/open source/i);
    expect(text).not.toContain('Backend status');
    expect(text).not.toContain('Open scanner');
    expect(text).not.toContain('Start with a category');
    expect(text.indexOf('Your reports')).toBeLessThan(text.indexOf('Verify a claim'));
    // Status dot is placed in the top bar.
    const options = navigation.setOptions.mock.calls.at(-1)?.[0];
    expect(options.headerRight()).not.toBeNull();
    // Explore on Your reports opens Explore; Explore on Recent checks
    // opens all recent news.
    await act(async () => pressByLabel(renderer, 'Explore').props.onPress());
    expect(rootNavigate).toHaveBeenCalledWith('Explore');
    await act(async () => pressByLabel(renderer, 'Explore all recent news').props.onPress());
    expect(rootNavigate).toHaveBeenCalledWith('Trending');
  });

  it('admin home is unchanged with backend status card', async () => {
    const { navigation, text } = await renderHome('admin');
    expect(text).not.toContain('Evidence-based fact checking');
    expect(text).toContain('App users');
    expect(text).toContain('Backend status');
    expect(text).not.toContain('Open scanner');
    expect(text).not.toContain('Start with a category');
    expect(text.indexOf('Verify a claim')).toBeLessThan(text.indexOf('Your reports'));
    const options = navigation.setOptions.mock.calls.at(-1)?.[0];
    // v9: bell shows for every logged-in role; status dot stays Guest/User only.
    expect(options.headerRight()).not.toBeNull();
  });

  it('switching guest to user to admin on the same Home screen keeps hooks stable', async () => {
    const store = makeStore();
    store.dispatch(enterGuest());
    const navigation = { navigate: jest.fn(), setOptions: jest.fn(), addListener: jest.fn(() => jest.fn()) };
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <Provider store={store}>
          <HomeScreen navigation={navigation as never} route={{ key: 'Home', name: 'Home' } as never} />
        </Provider>,
      );
    });
    // Same mounted screen, role changes only. This must not throw
    // "Rendered more hooks than during the previous render".
    await act(async () => {
      store.dispatch(loginSuccess({ name: 'User', email: 'user@example.com', role: 'user' }));
    });
    expect(allText(renderer)).not.toContain('Backend status');
    await act(async () => {
      store.dispatch(loginSuccess({ name: 'Admin', email: 'admin@example.com', role: 'admin' }));
    });
    expect(allText(renderer)).toContain('Backend status');
    const adminOptions = navigation.setOptions.mock.calls.at(-1)?.[0];
    expect(adminOptions.headerRight()).not.toBeNull();
    await act(async () => {
      store.dispatch(loginSuccess({ name: 'User', email: 'user@example.com', role: 'user' }));
    });
    expect(allText(renderer)).not.toContain('Backend status');
    const userOptions = navigation.setOptions.mock.calls.at(-1)?.[0];
    expect(userOptions.headerRight()).not.toBeNull();
    renderer.unmount();
  });
});

describe('verify Guest/User layout', () => {
  async function renderScanner(role: 'guest' | 'admin') {
    const store = makeStore();
    if (role === 'guest') store.dispatch(enterGuest());
    else store.dispatch(loginSuccess({ name: 'Admin', email: 'admin@example.com', role: 'admin' }));
    store.dispatch(setDraft('A claim to clear'));
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <Provider store={store}>
          <ScannerScreen />
        </Provider>,
      );
    });
    return { store, renderer, text: allText(renderer) };
  }

  it('guest: no Scanner/demo text, category button selects, clear works', async () => {
    const { store, renderer, text } = await renderScanner('guest');
    expect(text).not.toContain('Scanner');
    expect(text).not.toMatch(/demo sample/i);
    expect(text).not.toContain('Evidence is retrieved from real sources');
    // Category button opens the list; selecting applies at once.
    await act(async () => pressByLabel(renderer, 'Category: All. Tap to change').props.onPress());
    await act(async () => pressByLabel(renderer, 'Select category Politics').props.onPress());
    expect(store.getState().history.category).toBe('Politics');
    // Clear button in the card header clears the draft.
    await act(async () => pressByLabel(renderer, 'Clear').props.onPress());
    expect(store.getState().history.draft).toBe('');
  });

  it('admin verify screen is unchanged', async () => {
    const { text } = await renderScanner('admin');
    expect(text).not.toContain('Scanner');
    expect(text).toMatch(/demo samples/i);
    expect(text).toContain('Category');
  });
});

describe('offline behaviour', () => {
  it('recognises offline errors', () => {
    expect(isOfflineError({ kind: 'network', message: 'x' })).toBe(true);
    expect(isOfflineError(new Error('Network Error'))).toBe(true);
    expect(isOfflineError(new Error('HTTP 500'))).toBe(false);
  });

  it('offline guest verify does not consume a guest search', async () => {
    mockVerify.mockRejectedValue(Object.assign(new Error('Network Error'), { kind: 'network' }));
    const before = await getGuestSearchesUsed();
    await expect(verifyClaim('Some claim text here')).rejects.toThrow('Network Error');
    expect(await getGuestSearchesUsed()).toBe(before);
  });
});
