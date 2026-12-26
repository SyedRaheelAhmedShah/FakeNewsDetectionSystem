/**
 * v12 tests: notification bell must be visible on Home.
 * Root cause was colour: header bar is always dark navy, bell used
 * theme text colour (same dark navy in light theme) = invisible.
 * Bell also returned null for Guest.
 */
import React from 'react';
import { Alert, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (fn: any) => {
    const React2 = require('react');
    React2.useEffect(fn, [fn]);
  },
}));
jest.mock('../../services/accountSync', () => ({
  fetchServerNotifications: jest.fn(async () => [
    { id: 'n1', isRead: false },
    { id: 'n2', isRead: false },
    { id: 'n3', isRead: true },
  ]),
  tryRegisterForPush: jest.fn(async () => false),
}));

import NotificationBell from '../../components/common/NotificationBell';
import auth, { enterGuest, loginSuccess } from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';

function makeStore(role: 'guest' | 'user' | 'admin') {
  const store = configureStore({ reducer: { auth, settings, history, chat } });
  if (role === 'guest') store.dispatch(enterGuest());
  else store.dispatch(loginSuccess({ name: role, email: `${role}@example.com`, role }));
  return store;
}

async function renderBell(role: 'guest' | 'user' | 'admin') {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={makeStore(role)}>
        <NotificationBell />
      </Provider>,
    );
  });
  return renderer;
}

function allText(renderer: TestRenderer.ReactTestRenderer): string {
  return renderer.root.findAllByType(Text)
    .map(t => [t.props.children].flat().join('')).join(' | ');
}

describe('v12 bell icon visible', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(['guest', 'user', 'admin'] as const)(
    '%s: bell renders white on dark header, 40dp target',
    async role => {
      const renderer = await renderBell(role);
      const bell = renderer.root.findByProps({ testID: 'notification-bell' });
      expect(bell.props.style.width).toBeGreaterThanOrEqual(40);
      expect(bell.props.style.height).toBeGreaterThanOrEqual(40);
      // Lucide icon inside must be white, not theme text colour.
      const icon = renderer.root.findAll(
        n => n.props?.size === 24 && typeof n.props?.color === 'string',
      )[0];
      expect(icon).toBeTruthy();
      expect(icon.props.color).toBe('#ffffff');
      renderer.unmount();
    },
  );

  it('logged-in user: badge shows unread 2, tap opens Notifications', async () => {
    const renderer = await renderBell('user');
    expect(allText(renderer)).toContain('2');
    const bell = renderer.root.findByProps({ testID: 'notification-bell' });
    await act(async () => bell.props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('Notifications');
    renderer.unmount();
  });

  it('guest: no badge, tap asks to log in', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const renderer = await renderBell('guest');
    expect(allText(renderer)).not.toContain('2');
    const bell = renderer.root.findByProps({ testID: 'notification-bell' });
    await act(async () => bell.props.onPress());
    expect(alert).toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as any[];
    const loginBtn = buttons.find(b => b.text === 'Log in');
    loginBtn.onPress();
    expect(mockNavigate).toHaveBeenCalledWith('Login');
    renderer.unmount();
  });
});
