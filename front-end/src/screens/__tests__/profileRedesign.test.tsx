/**
 * Profile redesign tests: grouped rows, guest prompts, sheets,
 * bottom buttons by auth state, Admin-only sections.
 */
import React from 'react';
import { Alert, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: () => undefined,
}));
jest.mock('../../services/authService', () => ({
  fetchAdminOverview: jest.fn(async () => ({ users: 2, admins: 1, reports: 3 })),
  changePassword: jest.fn(async () => undefined),
  deleteAccount: jest.fn(async () => undefined),
  updateCredentials: jest.fn(async () => undefined),
  updateProfileName: jest.fn(async (name: string) => ({ name, email: 'user@example.com', role: 'user' })),
}));
jest.mock('../../services/backend', () => ({
  getHealth: jest.fn(async () => ({ providers: { tavily: true } })),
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

import { ProfileScreen } from '../settings/SettingsScreens';
import { changePassword, deleteAccount } from '../../services/authService';
import auth, { enterGuest, loginSuccess } from '../../store/slices/authSlice';
import settings from '../../store/slices/settingsSlice';
import history from '../../store/slices/historySlice';
import chat from '../../store/slices/chatSlice';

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

async function renderProfile(setup: (store: ReturnType<typeof makeStore>) => void) {
  const store = makeStore();
  setup(store);
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        <ProfileScreen />
      </Provider>,
    );
  });
  const press = async (label: string) => {
    const row = renderer.root.findAll(
      node => node.props?.accessibilityLabel === label && typeof node.props?.onPress === 'function',
    )[0];
    expect(row).toBeTruthy();
    await act(async () => {
      row.props.onPress();
    });
  };
  return { store, renderer, press, text: () => allText(renderer) };
}

const asGuest = (store: ReturnType<typeof makeStore>) => store.dispatch(enterGuest());
const asUser = (store: ReturnType<typeof makeStore>) =>
  store.dispatch(loginSuccess({ name: 'Syed Ahmed', email: 'user@example.com', role: 'user' }));
const asAdmin = (store: ReturnType<typeof makeStore>) =>
  store.dispatch(loginSuccess({ name: 'Admin', email: 'admin@example.com', role: 'admin' }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('guest profile', () => {
  it('shows G avatar, Guest name, grouped rows, no stats or extra text', async () => {
    const { text } = await renderProfile(asGuest);
    const shown = text();
    expect(shown).toContain('G');
    expect(shown).toContain('Guest');
    expect(shown).toContain('PREFERENCES');
    expect(shown).toContain('PRIVACY & DATA');
    expect(shown).toContain('ABOUT');
    expect(shown).toContain('Notifications');
    expect(shown).toContain('App Language');
    expect(shown).toContain('English');
    expect(shown).toContain('AI Chat');
    expect(shown).toContain('Auto-detect');
    expect(shown).toContain('Appearance');
    expect(shown).toContain('Change Name');
    expect(shown).toContain('Change Password');
    expect(shown).not.toContain('Change Code');
    expect(shown).not.toContain('Delete Account');
    expect(shown).toContain('App Permissions');
    expect(shown).toContain('Clear History');
    expect(shown).toContain('Trusted Sources');
    expect(shown).toContain('How VeriCheck Works');
    expect(shown).toContain('Version');
    expect(shown).toContain('1.0 (1)');
    expect(shown).not.toMatch(/3 free searches|Guest mode|Reports|Saved|Open settings|Admin only|Backend server/);
  });

  it('shows Log in and Sign up buttons openly, no Log out', async () => {
    const { renderer } = await renderProfile(asGuest);
    const titles = renderer.root.findAll(node => node.props?.title).map(node => node.props.title);
    expect(titles).toContain('Log in');
    expect(titles).toContain('Sign up');
    expect(titles).not.toContain('Log out');
  });

  it('prompts log in or sign up for Change Name and Password', async () => {
    const { press } = await renderProfile(asGuest);
    for (const label of ['Change Name', 'Change Password']) {
      await press(label);
      expect(Alert.alert).toHaveBeenCalledWith(
        'Log in to continue',
        'Please log in or sign up first.',
        expect.any(Array),
      );
    }
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('opens preferences sheets with current values', async () => {
    const { press, text, store } = await renderProfile(asGuest);
    await press('Notifications');
    expect(text()).toContain('Pause all notifications');
    expect(text()).toContain('Verification completed');
    await press('Close');
    await press('Appearance');
    expect(text()).toContain('Dark');
    await press('Dark');
    expect(store.getState().settings.theme).toBe('dark');
  });

  it('clear history asks for confirmation first', async () => {
    const { press } = await renderProfile(asGuest);
    await press('Clear History');
    expect(Alert.alert).toHaveBeenCalledWith(
      'Clear history?',
      expect.any(String),
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel' }),
        expect.objectContaining({ text: 'Clear', style: 'destructive' }),
      ]),
    );
  });

  it('permissions sheet has clean rows and no Open settings text', async () => {
    const { press, text } = await renderProfile(asGuest);
    await press('App Permissions');
    const shown = text();
    expect(shown).toContain('Photos and media');
    expect(shown).toContain('Storage');
    expect(shown).toContain('Camera');
    expect(shown).not.toContain('Open settings');
  });
});

describe('logged-in user profile', () => {
  it('shows first letter avatar, name, Log out, no admin sections', async () => {
    const { renderer, text } = await renderProfile(asUser);
    const shown = text();
    expect(shown).toContain('S');
    expect(shown).toContain('Syed Ahmed');
    expect(shown).not.toMatch(/Admin only|Backend server|Update admin credentials/);
    const titles = renderer.root.findAll(node => node.props?.title).map(node => node.props.title);
    expect(titles).toContain('Log out');
    expect(titles).not.toContain('Log in');
    expect(titles).not.toContain('Sign up');
  });

  async function openChangePassword() {
    const view = await renderProfile(asUser);
    await view.press('Change Password');
    const setField = async (label: string, value: string) => {
      const field = view.renderer.root.findAll(
        node => node.props?.accessibilityLabel === label
          && typeof node.props?.onChangeText === 'function',
      )[0];
      expect(field).toBeTruthy();
      await act(async () => field.props.onChangeText(value));
    };
    const submit = async () => {
      const btn = view.renderer.root.findAll(
        node => node.props?.title === 'Change password',
      )[0];
      expect(btn).toBeTruthy();
      await act(async () => { await btn.props.onPress(); });
    };
    return { ...view, setField, submit };
  }

  it('change password shows old, new and confirm fields', async () => {
    const { text } = await openChangePassword();
    expect(text()).toContain('Old password');
    expect(text()).toContain('New password');
    expect(text()).toContain('Confirm new password');
  });

  it('change password validates mismatch before calling backend', async () => {
    const { setField, submit, text } = await openChangePassword();
    await setField('Old password', 'oldpass123');
    await setField('New password', 'newpass123');
    await setField('Confirm new password', 'different123');
    await submit();
    expect(text()).toContain('Passwords do not match.');
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('change password wrong old password shows backend error', async () => {
    (changePassword as jest.Mock).mockRejectedValueOnce(
      new Error('Current password is incorrect.'),
    );
    const { setField, submit, text } = await openChangePassword();
    await setField('Old password', 'wrongold123');
    await setField('New password', 'newpass123');
    await setField('Confirm new password', 'newpass123');
    await submit();
    expect(changePassword).toHaveBeenCalledWith('wrongold123', 'newpass123');
    expect(text()).toContain('Current password is incorrect.');
  });

  it('change password success confirms and signs out', async () => {
    const { setField, submit, store } = await openChangePassword();
    await setField('Old password', 'oldpass123');
    await setField('New password', 'newpass123');
    await setField('Confirm new password', 'newpass123');
    await submit();
    expect(changePassword).toHaveBeenCalledWith('oldpass123', 'newpass123');
    expect(Alert.alert).toHaveBeenCalledWith(
      'Password changed',
      'Sign in again with your new password.',
    );
    expect(store.getState().auth.user).toBeNull();
  });


  it('change name opens a full screen replacing profile, back returns', async () => {
    const { press, text } = await renderProfile(asUser);
    await press('Change Name');
    expect(text()).toContain('Full name');
    expect(text()).not.toContain('PREFERENCES');
    await press('Back');
    expect(text()).toContain('PREFERENCES');
  });

  it('change password opens a full screen replacing profile', async () => {
    const { press, text } = await renderProfile(asUser);
    await press('Change Password');
    expect(text()).toContain('Old password');
    expect(text()).not.toContain('PREFERENCES');
    await press('Back');
    expect(text()).toContain('PREFERENCES');
  });

  it('delete account row shows for user, password required, success signs out', async () => {
    const { renderer, press, text, store } = await renderProfile(asUser);
    expect(text()).toContain('Delete Account');
    await press('Delete Account');
    expect(text()).not.toContain('PREFERENCES');
    const btn = () => renderer.root.findAll(
      node => node.props?.title === 'Delete Account'
        && typeof node.props?.onPress === 'function',
    )[0];
    await act(async () => { btn().props.onPress(); });
    expect(text()).toContain('Enter your password.');
    expect(deleteAccount).not.toHaveBeenCalled();
    const field = renderer.root.findAll(
      node => node.props?.accessibilityLabel === 'Password'
        && typeof node.props?.onChangeText === 'function',
    )[0];
    await act(async () => field.props.onChangeText('StrongPass123'));
    await act(async () => { btn().props.onPress(); });
    // Confirmation alert: press its destructive Delete button.
    const call = (Alert.alert as jest.Mock).mock.calls.at(-1);
    expect(call[0]).toBe('Delete account?');
    const deleteBtn = call[2].find((b: { text: string }) => b.text === 'Delete');
    await act(async () => { await deleteBtn.onPress(); });
    expect(deleteAccount).toHaveBeenCalledWith('StrongPass123');
    expect(store.getState().auth.user).toBeNull();
  });

  it('about sheets open trusted sources and how it works', async () => {
    const { press, text } = await renderProfile(asUser);
    await press('Trusted Sources');
    expect(text()).toContain('Google Fact Check Tools');
    expect(text()).not.toContain('Configured');
    await press('Close');
    await press('How VeriCheck Works');
    expect(text()).toContain('Weak evidence means Unverified.');
  });
});

describe('admin profile', () => {
  it('keeps Admin and Backend sections for Admin only', async () => {
    const { text } = await renderProfile(asAdmin);
    const shown = text();
    expect(shown).toContain('ADMIN');
    expect(shown).toContain('Admin only');
    expect(shown).toContain('Update admin credentials');
    expect(shown).not.toContain('Delete Account');
  });
});
