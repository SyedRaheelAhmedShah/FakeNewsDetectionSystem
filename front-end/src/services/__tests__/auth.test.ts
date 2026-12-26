/**
 * Real server-auth wiring tests: authService + api token behaviour with a
 * mocked HTTP adapter and the in-memory keychain mock (jest.setup.js).
 * No network, no fabricated verification results.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setApiBaseUrl } from '../../config';
import {
  api, apiGet, apiPost, setSessionExpiredHandler,
} from '../api';
import {
  changePassword, fetchCurrentUser, login, logoutFromServer,
  requestPasswordReset, resetPassword, signup, updateProfileName,
} from '../authService';
import {
  clearTokens, getCachedTokens, loadTokens, setCachedTokensForTests,
  storeTokens,
} from '../authTokens';
import { restoreSession } from '../sessionStorage';

interface RecordedCall {
  method: string;
  url: string;
  data: unknown;
  authorization?: string;
}

type Handler = (call: RecordedCall) => { status: number; data: unknown };

let calls: RecordedCall[] = [];
let handler: Handler = () => ({ status: 200, data: {} });

const USER = {
  id: 'user-1', email: 'syed@example.com', display_name: 'Syed',
  role: 'user', is_active: true, is_verified: false,
  profile: {}, preferences: {},
};
const tokenBody = (access = 'access-1', refresh = 'refresh-1') => ({
  access_token: access, refresh_token: refresh,
  token_type: 'bearer', expires_in: 1800, user: USER,
});

function httpError(status: number, data: unknown, config: unknown) {
  const error = new Error(`HTTP ${status}`) as Error & Record<string, unknown>;
  error.isAxiosError = true;
  error.response = { status, data, headers: {}, config };
  error.config = config;
  return error;
}

beforeAll(async () => {
  await setApiBaseUrl('https://api.example.com');
  api.defaults.adapter = async config => {
    const data = typeof config.data === 'string' && config.data
      ? JSON.parse(config.data) : config.data;
    const headers = (config.headers ?? {}) as Record<string, string>;
    const call: RecordedCall = {
      method: (config.method ?? 'get').toLowerCase(),
      url: config.url ?? '',
      data,
      authorization: headers.Authorization,
    };
    calls.push(call);
    const result = handler(call);
    if (result.status >= 400) throw httpError(result.status, result.data, config);
    return {
      data: result.data, status: result.status, statusText: 'OK',
      headers: {}, config,
    };
  };
});

beforeEach(async () => {
  calls = [];
  handler = () => ({ status: 200, data: {} });
  setSessionExpiredHandler(null);
  await clearTokens();
  await AsyncStorage.clear();
});

afterAll(async () => {
  await setApiBaseUrl(null);
  setSessionExpiredHandler(null);
});

describe('login / signup', () => {
  it('login posts credentials, stores tokens in keychain only, returns user', async () => {
    handler = call => {
      expect(call.url).toBe('/auth/login');
      expect(call.data).toEqual({ email: 'syed@example.com', password: 'password-123' });
      expect(call.authorization).toBeUndefined();
      return { status: 200, data: tokenBody() };
    };
    const user = await login('  Syed@Example.com ', 'password-123');
    expect(user).toMatchObject({ id: 'user-1', name: 'Syed', email: 'syed@example.com' });
    expect(getCachedTokens()?.accessToken).toBe('access-1');
    // Tokens survive via keychain, and never touch AsyncStorage plaintext.
    setCachedTokensForTests(null);
    expect((await loadTokens())?.refreshToken).toBe('refresh-1');
    const keys = await AsyncStorage.getAllKeys();
    for (const key of keys) {
      const value = await AsyncStorage.getItem(key);
      expect(value ?? '').not.toContain('access-1');
      expect(value ?? '').not.toContain('refresh-1');
      expect(value ?? '').not.toContain('password-123');
    }
  });

  it('signup posts display_name and signs the user in (no OTP step)', async () => {
    handler = call => {
      expect(call.url).toBe('/auth/signup');
      expect(call.data).toEqual({
        email: 'syed@example.com', password: 'password-123', display_name: 'Syed',
      });
      return { status: 201, data: tokenBody() };
    };
    const user = await signup('Syed', 'syed@example.com', 'password-123');
    expect(user.email).toBe('syed@example.com');
    expect(getCachedTokens()).not.toBeNull();
  });

  it('signup duplicate email surfaces HTTP 409', async () => {
    handler = () => ({
      status: 409,
      data: { detail: 'An account with this email already exists.' },
    });
    await expect(signup('Syed', 'syed@example.com', 'password-123'))
      .rejects.toMatchObject({ status: 409 });
    expect(getCachedTokens()).toBeNull();
  });

  it('rejects a short new password before any request (backend minimum 8)', async () => {
    await expect(signup('Syed', 'syed@example.com', 'short')).rejects.toThrow(/8-128/);
    expect(calls).toHaveLength(0);
  });
});

describe('Bearer header + refresh', () => {
  it('sends Authorization: Bearer on history requests when signed in', async () => {
    await storeTokens({
      accessToken: 'access-1', refreshToken: 'refresh-1',
      accessExpiresAt: Date.now() + 30 * 60_000,
    });
    handler = () => ({ status: 200, data: { items: [] } });
    await apiGet('/history');
    expect(calls[0].authorization).toBe('Bearer access-1');
  });

  it('refreshes proactively before a verify POST when near expiry, sending it once', async () => {
    await storeTokens({
      accessToken: 'access-old', refreshToken: 'refresh-old',
      accessExpiresAt: Date.now() + 5_000, // within the 60s skew
    });
    handler = call => {
      if (call.url === '/auth/refresh') {
        expect(call.data).toEqual({ refresh_token: 'refresh-old' });
        return { status: 200, data: tokenBody('access-new', 'refresh-new') };
      }
      return { status: 200, data: { ok: true } };
    };
    await apiPost('/verify', { text: 'a claim' });
    const verifyCalls = calls.filter(c => c.url === '/verify');
    expect(verifyCalls).toHaveLength(1); // never double-runs evidence search
    expect(verifyCalls[0].authorization).toBe('Bearer access-new');
    expect(getCachedTokens()?.refreshToken).toBe('refresh-new'); // rotated + stored
    setCachedTokensForTests(null);
    expect((await loadTokens())?.accessToken).toBe('access-new');
  });

  it('on 401 refreshes once and retries an idempotent GET', async () => {
    await storeTokens({
      accessToken: 'access-old', refreshToken: 'refresh-old',
      accessExpiresAt: Date.now() + 30 * 60_000,
    });
    let historyAttempts = 0;
    handler = call => {
      if (call.url === '/auth/refresh') {
        return { status: 200, data: tokenBody('access-new', 'refresh-new') };
      }
      historyAttempts += 1;
      return historyAttempts === 1
        ? { status: 401, data: { detail: 'Access token expired.' } }
        : { status: 200, data: { items: [] } };
    };
    await apiGet('/history');
    expect(historyAttempts).toBe(2);
    expect(calls.filter(c => c.url === '/auth/refresh')).toHaveLength(1);
    expect(calls[calls.length - 1].authorization).toBe('Bearer access-new');
  });

  it('never retries a POST after 401 (verify must not double-run)', async () => {
    await storeTokens({
      accessToken: 'access-1', refreshToken: 'refresh-1',
      accessExpiresAt: Date.now() + 30 * 60_000,
    });
    handler = () => ({ status: 401, data: { detail: 'nope' } });
    await expect(apiPost('/verify', { text: 'a claim' }))
      .rejects.toMatchObject({ status: 401 });
    expect(calls.filter(c => c.url === '/verify')).toHaveLength(1);
    expect(calls.filter(c => c.url === '/auth/refresh')).toHaveLength(0);
  });

  it('refresh rejection clears the session and fires the expired handler', async () => {
    await storeTokens({
      accessToken: 'access-old', refreshToken: 'refresh-revoked',
      accessExpiresAt: Date.now() - 1_000,
    });
    const onExpired = jest.fn();
    setSessionExpiredHandler(onExpired);
    handler = () => ({ status: 401, data: { detail: 'Invalid or revoked refresh token.' } });
    await expect(apiGet('/history')).rejects.toMatchObject({ status: 401 });
    expect(getCachedTokens()).toBeNull();
    expect(await loadTokens()).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
    // The original request was not sent anonymously.
    expect(calls.filter(c => c.url === '/history')).toHaveLength(0);
  });

  it('refresh network failure keeps stored tokens (session may still be valid)', async () => {
    await storeTokens({
      accessToken: 'access-old', refreshToken: 'refresh-1',
      accessExpiresAt: Date.now() - 1_000,
    });
    handler = () => ({ status: 503, data: { detail: 'down' } });
    await expect(apiGet('/history', { retries: 0 })).rejects.toBeTruthy();
    expect(getCachedTokens()?.refreshToken).toBe('refresh-1');
    expect(calls.filter(c => c.url === '/history')).toHaveLength(0);
  });
});

describe('profile, password, logout, reset', () => {
  beforeEach(async () => {
    await storeTokens({
      accessToken: 'access-1', refreshToken: 'refresh-1',
      accessExpiresAt: Date.now() + 30 * 60_000,
    });
  });

  it('fetchCurrentUser uses GET /auth/me with Bearer', async () => {
    handler = call => {
      expect(call).toMatchObject({ method: 'get', url: '/auth/me', authorization: 'Bearer access-1' });
      return { status: 200, data: USER };
    };
    expect((await fetchCurrentUser()).name).toBe('Syed');
  });

  it('updateProfileName PATCHes /auth/me', async () => {
    handler = call => {
      expect(call).toMatchObject({ method: 'patch', url: '/auth/me' });
      expect(call.data).toEqual({ display_name: 'Syed A' });
      return { status: 200, data: { ...USER, display_name: 'Syed A' } };
    };
    expect((await updateProfileName('Syed A')).name).toBe('Syed A');
  });

  it('changePassword posts current + new password with Bearer', async () => {
    handler = call => {
      expect(call.url).toBe('/auth/change-password');
      expect(call.data).toEqual({
        current_password: 'password-123', new_password: 'new-password-456',
      });
      expect(call.authorization).toBe('Bearer access-1');
      return { status: 200, data: { password_changed: true } };
    };
    await changePassword('password-123', 'new-password-456');
  });

  it('logout posts the refresh token then clears local tokens', async () => {
    handler = call => {
      expect(call.url).toBe('/auth/logout');
      expect(call.data).toEqual({ refresh_token: 'refresh-1' });
      return { status: 200, data: { logged_out: true } };
    };
    await logoutFromServer();
    expect(getCachedTokens()).toBeNull();
    expect(await loadTokens()).toBeNull();
  });

  it('forgot-password returns generic message and passes dev code through', async () => {
    handler = call => {
      expect(call.url).toBe('/auth/forgot-password');
      expect(call.authorization).toBeUndefined();
      return {
        status: 200,
        data: { message: 'If an account exists…', dev_reset_code: '123456' },
      };
    };
    const result = await requestPasswordReset('syed@example.com');
    expect(result.devResetCode).toBe('123456');
  });

  it('resetPassword posts email + 6-digit code + new password', async () => {
    handler = call => {
      expect(call.url).toBe('/auth/reset-password');
      expect(call.data).toEqual({ email: 'syed@example.com', code: '123456', new_password: 'new-password-456' });
      return { status: 200, data: { password_reset: true } };
    };
    await resetPassword('syed@example.com', '123456', 'new-password-456');
  });
});

describe('session restore', () => {
  it('no stored tokens -> signed out, no server call', async () => {
    const session = await restoreSession();
    expect(session.user).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('validates stored tokens against /auth/me instead of trusting local data', async () => {
    await storeTokens({
      accessToken: 'access-1', refreshToken: 'refresh-1',
      accessExpiresAt: Date.now() + 30 * 60_000,
    });
    // Legacy local-profile record must be ignored (and removed).
    await AsyncStorage.setItem(
      '@vericheck/session/v1',
      JSON.stringify({ name: 'Fake Local', email: 'fake@example.com', role: 'admin' }),
    );
    handler = () => ({ status: 200, data: USER });
    const session = await restoreSession();
    expect(session.user).toMatchObject({ name: 'Syed', email: 'syed@example.com', role: 'user' });
    expect(await AsyncStorage.getItem('@vericheck/session/v1')).toBeNull();
  });

  it('rejected session -> sessionExpired and tokens cleared', async () => {
    await storeTokens({
      accessToken: 'access-old', refreshToken: 'refresh-revoked',
      accessExpiresAt: Date.now() - 1_000,
    });
    handler = () => ({ status: 401, data: { detail: 'Invalid or revoked refresh token.' } });
    const session = await restoreSession();
    expect(session.user).toBeNull();
    expect(session.sessionExpired).toBe(true);
    expect(await loadTokens()).toBeNull();
  });
});
