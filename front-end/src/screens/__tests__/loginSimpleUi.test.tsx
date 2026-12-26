/**
 * Login navigation + simple Guest/User UI tests.
 * Backend login already returns 200; these tests prove the app leaves
 * the Login screen after success and shows a simple error after failure.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('../../services/authService', () => ({
  login: jest.fn(),
  signup: jest.fn(),
  changePassword: jest.fn(),
  fetchAdminOverview: jest.fn(),
  updateCredentials: jest.fn(),
  updateProfileName: jest.fn(),
}));
jest.mock('../../services/localPersistence', () => ({
  loadHistory: jest.fn(async () => undefined),
  clearStoredHistory: jest.fn(async () => undefined),
}));
jest.mock('../../services/sessionStorage', () => ({
  saveSession: jest.fn(async () => true),
  forgetLoginEmail: jest.fn(async () => undefined),
  clearSession: jest.fn(async () => undefined),
}));
jest.mock('../../components/common/sections', () => {
  const ReactLocal = require('react');
  const { Text: TextLocal, View } = require('react-native');
  return {
    Notice: ({ message }: { message: string }) =>
      ReactLocal.createElement(TextLocal, null, message),
    SectionCard: ({ title, subtitle, children }: any) =>
      ReactLocal.createElement(
        View,
        null,
        ReactLocal.createElement(TextLocal, null, title),
        subtitle ? ReactLocal.createElement(TextLocal, null, subtitle) : null,
        children,
      ),
    HeadlineItem: () => null,
    StatGrid: ({ children }: any) => ReactLocal.createElement(View, null, children),
    StatTile: ({ label, value }: any) =>
      ReactLocal.createElement(TextLocal, null, `${label}: ${value}`),
    relativeTime: () => 'now',
    errorMessage: (e: unknown) => String(e),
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

import LoginScreen from '../auth/LoginScreen';
import HomeScreen from '../home/HomeScreen';
import { profileSectionsForRole } from '../settings/SettingsScreens';
import { login } from '../../services/authService';
import { loginErrorMessage } from '../../utils/errors';
import auth, { enterGuest, loginSuccess } from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';

const mockLogin = login as jest.Mock;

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

async function renderLogin() {
  const store = makeStore();
  const navigation = { navigate: jest.fn(), reset: jest.fn(), goBack: jest.fn() };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        {/* Test navigation object stands in for React Navigation. */}
        <LoginScreen navigation={navigation as never} route={{ key: 'Login', name: 'Login' } as never} />
      </Provider>,
    );
  });
  const fields = renderer.root.findAll(node => typeof node.props?.onChangeText === 'function' && node.props?.label);
  await act(async () => {
    fields.find(f => f.props.label === 'Email')?.props.onChangeText('user@example.com');
    fields.find(f => f.props.label === 'Password')?.props.onChangeText('secret123');
  });
  const pressLogin = async () => {
    const button = renderer.root.findAll(node => node.props?.title === 'Login')[0];
    await act(async () => {
      await button.props.onPress();
    });
  };
  return { store, navigation, renderer, pressLogin };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('login', () => {
  it('goes to the main app after successful login', async () => {
    mockLogin.mockResolvedValue({ name: 'User', email: 'user@example.com', role: 'user' });
    const { store, navigation, renderer, pressLogin } = await renderLogin();

    expect(allText(renderer)).not.toMatch(/Server account|backend must be running|secure keychain/i);
    await pressLogin();

    expect(mockLogin).toHaveBeenCalledWith('user@example.com', 'secret123');
    expect(store.getState().auth.isLoggedIn).toBe(true);
    expect(navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'App' }] });
  });

  it('shows a simple error and stays on login after wrong password', async () => {
    mockLogin.mockRejectedValue(Object.assign(new Error('Backend error (HTTP 401)'), { status: 401 }));
    const { navigation, renderer, pressLogin } = await renderLogin();

    await pressLogin();

    expect(allText(renderer)).toContain('Wrong email or password. Please try again.');
    expect(navigation.reset).not.toHaveBeenCalled();
  });

  it('maps connection failure to a simple message', () => {
    expect(loginErrorMessage(new Error('Network Error'))).toBe(
      'Cannot connect. Check your internet and try again.',
    );
    expect(loginErrorMessage(Object.assign(new Error('locked'), { status: 423 }))).toContain('locked');
  });
});

describe('simple Guest/User home', () => {
  async function renderHome(setup: (store: ReturnType<typeof makeStore>) => void) {
    const store = makeStore();
    setup(store);
    const navigation = { navigate: jest.fn(), addListener: jest.fn(() => jest.fn()) };
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <Provider store={store}>
          <HomeScreen navigation={navigation as never} route={{ key: 'Home', name: 'Home' } as never} />
        </Provider>,
      );
    });
    return allText(renderer);
  }

  it('guest does not see server status', async () => {
    const text = await renderHome(store => store.dispatch(enterGuest()));
    expect(text).toContain('Verify a claim');
    expect(text).not.toMatch(/Backend status|evidence providers configured|model available/i);
  });

  it('user does not see server status', async () => {
    const text = await renderHome(store =>
      store.dispatch(loginSuccess({ name: 'User', email: 'user@example.com', role: 'user' })),
    );
    expect(text).not.toMatch(/Backend status|evidence providers configured|model available/i);
  });

  it('admin still sees server status', async () => {
    const text = await renderHome(store =>
      store.dispatch(loginSuccess({ name: 'Admin', email: 'admin@example.com', role: 'admin' })),
    );
    expect(text).toContain('Backend status');
  });
});

describe('profile sections by role', () => {
  it('guest and user have no Admin or Backend server section', () => {
    for (const role of [undefined, 'user']) {
      const keys = profileSectionsForRole(role).map(section => section.key);
      expect(keys).not.toContain('admin');
      expect(keys).not.toContain('backend');
      expect(keys).toContain('account');
    }
  });

  it('admin has Admin and Backend server sections', () => {
    const keys = profileSectionsForRole('admin').map(section => section.key);
    expect(keys).toContain('admin');
    expect(keys).toContain('backend');
  });
});
