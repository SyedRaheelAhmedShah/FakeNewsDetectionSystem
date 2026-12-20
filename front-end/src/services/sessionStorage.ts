/**
 * Local-profile session storage. The FastAPI backend has NO auth endpoints,
 * so there is no server session, token, or logout call — this stores only the
 * local profile's name/email/role in AsyncStorage so the app can restore it
 * on restart. No password or credential material is ever stored here.
 * The UI must label this as a local profile, not a server account.
 */
import { setAuthToken } from './api';
import type { User } from '../types';

const STORAGE_KEYS = {
  SESSION: '@vericheck/session/v1',
  ONBOARDING: '@vericheck/onboarding/v1',
  REMEMBERED_EMAIL: '@vericheck/login-email/v1',
  // Legacy key from the removed server-session flow; cleaned up on sight.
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
}

// Load the native module lazily so an unlinked module cannot crash startup.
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

/** Persist the local profile. Returns false if storage failed (the profile
 *  still works in memory for this run). */
export function saveSession(user: User): Promise<boolean> {
  return serializeSession(async () => {
    try {
      const storage = await getStorage();
      await rememberLoginEmail(user.email);
      await storage.removeItem(STORAGE_KEYS.LEGACY_ACTIVE_SESSION);
      await storage.setItem(
        STORAGE_KEYS.SESSION,
        JSON.stringify({ name: user.name, email: user.email, role: user.role }),
      );
      return true;
    } catch {
      console.warn('Local profile could not be saved; it will not survive a restart.');
      return false;
    }
  });
}

/** Clear the local profile. Local only — there is no server logout. */
export function clearSession(): Promise<void> {
  return serializeSession(async () => {
    const storage = await getStorage();
    await storage.removeItem(STORAGE_KEYS.SESSION);
    await storage.removeItem(STORAGE_KEYS.LEGACY_ACTIVE_SESSION);
    setAuthToken();
  });
}

export async function saveOnboarding() {
  const storage = await getStorage();
  await storage.setItem(STORAGE_KEYS.ONBOARDING, 'true');
}

export function restoreSession(): Promise<RestoredSession> {
  return serializeSession(async () => {
    setAuthToken();
    const storage = await getStorage();
    const [onboarding, email, session] = await Promise.all([
      storage.getItem(STORAGE_KEYS.ONBOARDING),
      storage.getItem(STORAGE_KEYS.REMEMBERED_EMAIL),
      storage.getItem(STORAGE_KEYS.SESSION),
    ]);
    let user: User | null = null;
    if (session) {
      try {
        const saved = JSON.parse(session) as { name?: unknown; email?: unknown; role?: unknown };
        if (saved && typeof saved.name === 'string' && saved.name.trim() && emailValue(saved.email)) {
          user = {
            name: saved.name,
            email: emailValue(saved.email),
            role: saved.role === 'admin' || saved.role === 'moderator' || saved.role === 'fact_checker'
              ? saved.role : 'user',
          };
        }
      } catch { console.warn('Stored local profile could not be restored. Sign in again.'); }
    }
    return {
      user,
      onboarded: onboarding === 'true',
      rememberedEmail: emailValue(email) || user?.email || '',
    };
  });
}

export function storageErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
