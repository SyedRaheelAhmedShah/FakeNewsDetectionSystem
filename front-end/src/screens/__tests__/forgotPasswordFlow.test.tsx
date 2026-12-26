/**
 * Forgot password flow: email code step first, then a next screen
 * with new password + confirm new password. Same for User and Admin
 * (the screen is reached from Login, before any role exists).
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../services/authService', () => ({
  resetPassword: jest.fn(async () => undefined),
}));

import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import ResetPasswordScreen from '../auth/ResetPasswordScreen';
import { resetPassword } from '../../services/authService';
import auth from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';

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

async function renderReset() {
  const navigation = { popToTop: jest.fn(), navigate: jest.fn() };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    const store = configureStore({ reducer: { auth, settings, history, chat } });
    renderer = TestRenderer.create(
      <Provider store={store}>
      <ResetPasswordScreen
        navigation={navigation as never}
        route={{ key: 'ResetPassword', name: 'ResetPassword', params: { email: 'user@example.com' } } as never}
      />
      </Provider>,
    );
  });
  const setField = async (label: string, value: string) => {
    const field = renderer.root.findAll(
      node => node.props?.label === label && typeof node.props?.onChangeText === 'function',
    )[0];
    expect(field).toBeTruthy();
    await act(async () => field.props.onChangeText(value));
  };
  const pressTitle = async (title: string) => {
    const btn = renderer.root.findAll(node => node.props?.title === title)[0];
    expect(btn).toBeTruthy();
    await act(async () => { await btn.props.onPress(); });
  };
  return { renderer, navigation, setField, pressTitle, text: () => allText(renderer) };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('forgot password flow', () => {
  it('code step first, then new + confirm screen, then done', async () => {
    const { setField, pressTitle, text, navigation } = await renderReset();
    // Step 1: code only, no password fields yet.
    expect(text()).toContain('Enter code');
    expect(text()).not.toContain('Confirm new password');
    await setField('6-digit code', '123456');
    await pressTitle('Continue');
    // Step 2: new password + confirm new password.
    expect(text()).toContain('New password');
    expect(text()).toContain('Confirm new password');
    await setField('New password', 'newpass123');
    await setField('Confirm new password', 'newpass123');
    await pressTitle('Reset password');
    expect(resetPassword).toHaveBeenCalledWith('user@example.com', '123456', 'newpass123');
    expect(text()).toContain('Password changed');
    await pressTitle('Return to login');
    expect(navigation.popToTop).toHaveBeenCalled();
  });

  it('short code stays on code step with error', async () => {
    const { setField, pressTitle, text } = await renderReset();
    await setField('6-digit code', '123');
    await pressTitle('Continue');
    expect(text()).toContain('Enter the 6-digit code from your email.');
    expect(text()).not.toContain('Confirm new password');
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('mismatched confirm shows error and does not call backend', async () => {
    const { setField, pressTitle, text } = await renderReset();
    await setField('6-digit code', '123456');
    await pressTitle('Continue');
    await setField('New password', 'newpass123');
    await setField('Confirm new password', 'different123');
    await pressTitle('Reset password');
    expect(text()).toContain('Passwords do not match.');
    expect(resetPassword).not.toHaveBeenCalled();
  });
});
