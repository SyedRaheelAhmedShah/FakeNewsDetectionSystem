import { TurboModuleRegistry } from 'react-native';
import { api, getAuthToken, setAuthToken, requireApi } from './api';
import type { User } from '../types';
import { API_BASE_URL, USE_MOCK } from '../config';

const STORAGE_KEYS = {
  SESSION: '@vericheck/session/v1', // legacy development-preview session only
  ONBOARDING: '@vericheck/onboarding/v1',
  REMEMBERED_EMAIL: '@vericheck/login-email/v1',
  ACTIVE_SESSION: '@vericheck/secure-session-active/v1',
} as const;
const SERVICE = 'com.vericheck.auth.session.v1';
const options = { service: SERVICE };

// The Keychain package calls getEnforcing() at import time. Check the native
// registry first; importing an unlinked package can surface a Metro red screen
// even inside try/catch. Never downgrade tokens to unencrypted storage.
function loadKeychain() {
  if (!TurboModuleRegistry.get('RNKeychainManager')) {
    return null;
  }
  return require('react-native-keychain') as typeof import('react-native-keychain');
}
let sessionWork: Promise<unknown> = Promise.resolve();
function serializeSession<T>(work: () => Promise<T>): Promise<T> {
  const result = sessionWork.then(work);
  sessionWork = result.catch(() => {});
  return result;
}

interface RestoredSession {
  user: User | null;
  onboarded: boolean;
  rememberedEmail: string;
}

// Load optional native modules lazily so an unlinked module cannot crash startup.
export async function getStorage() {
  const module = require('@react-native-async-storage/async-storage') as typeof import('@react-native-async-storage/async-storage');
  const storage = module.default;
  if (!storage || typeof storage.getItem !== 'function'
      || typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function') {
    throw new Error('AsyncStorage native module is unavailable. Rebuild the mobile application.');
  }
  return storage;
}
const emailValue = (value: unknown): string =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? value.trim() : '';
function validUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const user = value as User;
  return typeof user.name === 'string' && !!emailValue(user.email)
    && ['user', 'admin', 'moderator', 'fact_checker'].includes(user.role);
}
export async function rememberLoginEmail(email: string) {
  const storage = await getStorage();
  const value = emailValue(email);
  if (value) await storage.setItem(STORAGE_KEYS.REMEMBERED_EMAIL, value);
}
export async function forgetLoginEmail() {
  const storage = await getStorage();
  await storage.removeItem(STORAGE_KEYS.REMEMBERED_EMAIL);
}

// Returns false when secure session persistence is unavailable. The current
// authenticated session can still run in memory, without any insecure fallback.
export function saveSession(user: User): Promise<boolean> {
  const token = getAuthToken();
  return serializeSession(() => saveSessionInternal(user, token));
}
async function saveSessionInternal(user: User, token?: string): Promise<boolean> {
  if (!USE_MOCK && (!token || token !== getAuthToken())) throw new Error('The authenticated session changed.');
  const storage = await getStorage();
  await rememberLoginEmail(user.email);
  await storage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
  if (USE_MOCK) {
    await storage.setItem(STORAGE_KEYS.SESSION, JSON.stringify({ name: user.name, email: user.email }));
    return true;
  }
  if (!token) throw new Error('No authenticated session to save.');
  await storage.removeItem(STORAGE_KEYS.SESSION);
  try {
    requireApi();
    const keychain = loadKeychain();
    if (!keychain) {
      console.warn('RNKeychainManager is not linked; rebuild the native application to restore sessions.');
      return false;
    }
    const saved = await keychain.setGenericPassword('vericheck-session',
      JSON.stringify({ user, token, origin: API_BASE_URL }),
      { ...options, accessible: keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
    if (!saved) return false;
    await storage.setItem(STORAGE_KEYS.ACTIVE_SESSION, 'true');
    return true;
  } catch {
    console.warn('Secure session storage unavailable; session will not survive a restart.');
    return false;
  }
}

export function clearSession(): Promise<void> { return serializeSession(clearSessionInternal); }
async function clearSessionInternal(): Promise<void> {
  const storage = await getStorage();
  // Disable restoration before deleting secure storage, including if the
  // optional keychain module is currently unavailable.
  await storage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
  await storage.removeItem(STORAGE_KEYS.SESSION);
  if (!USE_MOCK) {
    try {
      const keychain = loadKeychain();
      if (keychain) await keychain.resetGenericPassword(options);
    } catch { console.warn('Secure session cleanup unavailable. Automatic restoration disabled.'); }
    try { await api.post('/api/v1/auth/logout'); }
    catch { console.warn('Server logout unavailable; local session was cleared.'); }
  }
  setAuthToken();
}
export async function saveOnboarding() {
  const storage = await getStorage();
  await storage.setItem(STORAGE_KEYS.ONBOARDING, 'true');
}
export function restoreSession(): Promise<RestoredSession> { return serializeSession(restoreSessionInternal); }
async function restoreSessionInternal(): Promise<RestoredSession> {
  setAuthToken();
  const storage = await getStorage();
  const [onboarding, email, session] = await Promise.all([
    storage.getItem(STORAGE_KEYS.ONBOARDING),
    storage.getItem(STORAGE_KEYS.REMEMBERED_EMAIL),
    storage.getItem(USE_MOCK ? STORAGE_KEYS.SESSION : STORAGE_KEYS.ACTIVE_SESSION),
  ]);
  let user: User | null = null;
  if (session) {
    try {
      if (USE_MOCK) {
        const saved = JSON.parse(session);
        if (saved && typeof saved.name === 'string' && emailValue(saved.email)) {
          user = { name: saved.name, email: saved.email, role: 'user' };
        }
      } else if (session === 'true') {
        requireApi();
        const keychain = loadKeychain();
        const credentials = keychain ? await keychain.getGenericPassword(options) : false;
        if (credentials) {
          const saved = JSON.parse(credentials.password);
          if (saved && saved.origin === API_BASE_URL && validUser(saved.user)
              && typeof saved.token === 'string' && saved.token.trim()) {
            user = saved.user;
            setAuthToken(saved.token);
          }
        }
      }
    } catch { console.warn('Stored session could not be restored. Sign in again.'); }
    if (!user && !USE_MOCK) await storage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
  }
  return { user, onboarded: onboarding === 'true', rememberedEmail: emailValue(email) || user?.email || '' };
}
export function storageErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
