import { TurboModuleRegistry } from 'react-native';
import { saveSession, restoreSession, clearSession, rememberLoginEmail, forgetLoginEmail } from '../front-end/src/services/sessionStorage';
import { setAuthToken, getAuthToken } from '../front-end/src/services/api';
import * as Keychain from 'react-native-keychain';

const mockValues = new Map();
let mockCredential = false;
let mockToken;
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async key => mockValues.get(key) ?? null),
    setItem: jest.fn(async (key, value) => { mockValues.set(key, value); }),
    removeItem: jest.fn(async key => { mockValues.delete(key); }),
  },
}));
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'device-only' },
  setGenericPassword: jest.fn(async (username, password) => {
    mockCredential = { username, password };
    return { service: 'test' };
  }),
  getGenericPassword: jest.fn(async () => mockCredential),
  resetGenericPassword: jest.fn(async () => { mockCredential = false; return true; }),
}));
jest.mock('../front-end/src/config', () => ({ USE_MOCK: false, API_BASE_URL: 'https://backend.example' }));
jest.mock('../front-end/src/services/api', () => ({
  api: { post: jest.fn(async () => ({})) },
  requireApi: jest.fn(),
  setAuthToken: jest.fn(token => { mockToken = token; }),
  getAuthToken: jest.fn(() => mockToken),
}));

const user = { name: 'Sample User', email: 'sample@example.com', role: 'user' };
beforeEach(() => {
  mockValues.clear();
  mockCredential = false;
  mockToken = undefined;
  jest.clearAllMocks();
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({});
});

afterEach(() => jest.restoreAllMocks());

test('signup email can be suggested without creating an authenticated session', async () => {
  await rememberLoginEmail(user.email);
  expect(await restoreSession()).toEqual({ user: null, onboarded: false, rememberedEmail: user.email });
});

test('real session uses secure storage and survives a restart', async () => {
  setAuthToken('test-bearer-token');
  expect(await saveSession(user)).toBe(true);
  expect(JSON.parse(mockCredential.password).token).toBe('test-bearer-token');
  expect([...mockValues.values()].join(' ')).not.toContain('test-bearer-token');
  setAuthToken();
  expect((await restoreSession()).user).toEqual(user);
  expect(getAuthToken()).toBe('test-bearer-token');
});

test('logout removes secure session but retains the remembered email', async () => {
  setAuthToken('test-bearer-token');
  await saveSession(user);
  await clearSession();
  expect(mockCredential).toBe(false);
  expect(getAuthToken()).toBeUndefined();
  expect(await restoreSession()).toEqual({ user: null, onboarded: false, rememberedEmail: user.email });
  await forgetLoginEmail();
  expect((await restoreSession()).rememberedEmail).toBe('');
});

test('missing keychain does not fall back to saving login token in AsyncStorage', async () => {
  Keychain.setGenericPassword.mockRejectedValueOnce(new Error('not linked'));
  setAuthToken('must-not-store-this');
  expect(await saveSession(user)).toBe(false);
  expect([...mockValues.values()].join(' ')).not.toContain('must-not-store-this');
  expect((await restoreSession()).user).toBeNull();
});


test('unlinked RNKeychainManager is detected before loading the native package', async () => {
  TurboModuleRegistry.get.mockReturnValue(null);
  setAuthToken('in-memory-token');
  expect(await saveSession(user)).toBe(false);
  expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
  expect(getAuthToken()).toBe('in-memory-token');
  expect([...mockValues.values()].join(' ')).not.toContain('in-memory-token');
  expect((await restoreSession()).user).toBeNull();
  await clearSession();
  expect(Keychain.resetGenericPassword).not.toHaveBeenCalled();
  expect(getAuthToken()).toBeUndefined();
});

test('stale secure-session marker is discarded when the native module is absent', async () => {
  setAuthToken('test-bearer-token');
  expect(await saveSession(user)).toBe(true);
  TurboModuleRegistry.get.mockReturnValue(null);
  expect((await restoreSession()).user).toBeNull();
  expect(Keychain.getGenericPassword).not.toHaveBeenCalled();
  expect(mockValues.has('@vericheck/secure-session-active/v1')).toBe(false);
});
