/**
 * Session restore/clear for real server auth.
 *
 * Tokens live ONLY in the keychain (authTokens.ts). AsyncStorage holds no
 * credential material: just the remembered login email (convenience) and
 * the onboarding flag. Restore NEVER trusts a stored name/email — it loads
 * the tokens and validates them against GET /auth/me (the API client
 * refreshes first if the access token is near expiry). Legacy local-profile
 * records from the old local-auth build are deleted on sight; those users
 * sign in / sign up against the real backend once.
 */
import { fetchCurrentUser, logoutFromServer } from './authService';
import { clearTokens, loadTokens } from './authTokens';
import { isApiError } from './api';
import type { User } from '../types';

const STORAGE_KEYS = {
  ONBOARDING: '@vericheck/onboarding/v1',
  REMEMBERED_EMAIL: '@vericheck/login-email/v1',
  // Legacy local-profile keys (pre-server-auth build); cleaned up on sight.
  LEGACY_SESSION: '@vericheck/session/v1',
  LEGACY_PROFILE: '@vericheck/local-profile/v1',
  LEGACY_ACTIVE_SESSION: '@vericheck/secure-session-active/v1',
} as const;

let sessionWork: Promise<unknown> = Promise.resolve();
function serializeSession<T>(work: () => Promise<T>): Promise<T> {
  const result = sessionWork.then(work);
  sessionWork = result.catch(() => {});
  return result;
}

export interface RestoredSession {
  user: User | null;
  onboarded: boolean;
  rememberedEmail: string;
  /** Stored session was definitively rejected; user must sign in again. */
  sessionExpired?: boolean;
  /** Backend unreachable during restore; tokens kept for a later retry. */
  restoreError?: string;
}

// Load the native module lazily so an unlinked module cannot crash startup.
export async function getStorage() {
  const module = require('@react-native-async-storage/async-storage') as typeof import('@react-native-async-storage/async-storage');
  const storage = module.default ?? module;
  if (!storage || typeof storage.getItem !== 'function'
      || typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function') {
    throw new Error('AsyncStorage native module is unavailable. Rebuild the mobile application.');
  }
  return storage;
}

const emailValue = (value: unknown): string =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    ? value.trim() : '';

export async function rememberLoginEmail(email: string) {
  const storage = await getStorage();
  const value = emailValue(email);
  if (value) await storage.setItem(STORAGE_KEYS.REMEMBERED_EMAIL, value);
}
export async function forgetLoginEmail() {
  const storage = await getStorage();
  await storage.removeItem(STORAGE_KEYS.REMEMBERED_EMAIL);
}

async function removeLegacyKeys(): Promise<void> {
  try {
    const storage = await getStorage();
    await Promise.all([
      storage.removeItem(STORAGE_KEYS.LEGACY_SESSION),
      storage.removeItem(STORAGE_KEYS.LEGACY_PROFILE),
      storage.removeItem(STORAGE_KEYS.LEGACY_ACTIVE_SESSION),
    ]);
  } catch { /* legacy cleanup is best effort */ }
}

/**
 * After a successful server login/signup the tokens are already in the
 * keychain (authService stored them). This only remembers the email for the
 * login form and clears legacy local-profile records. Returns false if that
 * convenience write failed (the server session itself is unaffected).
 */
export function saveSession(user: User): Promise<boolean> {
  return serializeSession(async () => {
    try {
      await rememberLoginEmail(user.email);
      await removeLegacyKeys();
      return true;
    } catch {
      console.warn('Login email could not be remembered; the session itself is saved securely.');
      return false;
    }
  });
}

/** Sign out: revoke the refresh token on the server (best effort), then
 *  clear keychain tokens and legacy records. Remembered email is kept. */
export function clearSession(): Promise<void> {
  return serializeSession(async () => {
    await logoutFromServer();
    await removeLegacyKeys();
  });
}

export async function saveOnboarding() {
  const storage = await getStorage();
  await storage.setItem(STORAGE_KEYS.ONBOARDING, 'true');
}

export function restoreSession(): Promise<RestoredSession> {
  return serializeSession(async () => {
    const storage = await getStorage();
    const [onboarding, email] = await Promise.all([
      storage.getItem(STORAGE_KEYS.ONBOARDING),
      storage.getItem(STORAGE_KEYS.REMEMBERED_EMAIL),
    ]);
    await removeLegacyKeys();
    const base = {
      onboarded: onboarding === 'true',
      rememberedEmail: emailValue(email),
    };

    let tokens;
    try {
      tokens = await loadTokens();
    } catch (error) {
      // Secure storage unavailable: honest message, no fake session.
      return {
        ...base,
        user: null,
        restoreError: error instanceof Error ? error.message : String(error),
      };
    }
    if (!tokens) return { ...base, user: null };

    try {
      // Validate against the server; never trust stored name/email.
      const user = await fetchCurrentUser();
      return { ...base, user, rememberedEmail: base.rememberedEmail || user.email };
    } catch (error) {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        await clearTokens();
        return { ...base, user: null, sessionExpired: true };
      }
      // Backend unreachable / timeout / 5xx: keep the tokens so a later
      // restart (or sign-in) can succeed; do not invent a user.
      return {
        ...base,
        user: null,
        restoreError: error instanceof Error
          ? error.message
          : 'Could not reach the backend to restore your session.',
      };
    }
  });
}

export function storageErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
