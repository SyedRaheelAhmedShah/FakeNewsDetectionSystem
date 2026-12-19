import {api,setAuthToken} from './api';
import type { User } from '../types';
import { USE_MOCK } from '../config';

const STORAGE_KEYS = {
  SESSION: '@vericheck/session/v1',
  ONBOARDING: '@vericheck/onboarding/v1',
} as const;

interface StoredSession {
  name: string;
  email: string;
}

interface RestoredSession {
  user: User | null;
  onboarded: boolean;
}

// Load storage inside an async function so that native
// initialization errors can be caught by the caller.
export async function getStorage() {
  const module = await import('@react-native-async-storage/async-storage');

  const storage = module.default;

  if (
    !storage ||
    typeof storage.getItem !== 'function' ||
    typeof storage.setItem !== 'function' ||
    typeof storage.removeItem !== 'function'
  ) {
    throw new Error(
      'AsyncStorage native module is unavailable. ' +
        'Rebuild the Android application.',
    );
  }

  return storage;
}

export async function saveSession(user: User): Promise<void> {
  if (!USE_MOCK) {
    return;
  }

  const storage = await getStorage();

  const session: StoredSession = {
    name: user.name,
    email: user.email,
  };

  await storage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  if (!USE_MOCK) { try { await api.post('/api/v1/auth/logout'); } catch { console.warn('Server logout unavailable; token expires automatically.'); } finally { setAuthToken(); } }
  const storage = await getStorage();

  await storage.removeItem(STORAGE_KEYS.SESSION);
}

export async function saveOnboarding(): Promise<void> {
  const storage = await getStorage();

  await storage.setItem(STORAGE_KEYS.ONBOARDING, 'true');
}

export async function restoreSession(): Promise<RestoredSession> {
  const storage = await getStorage();

  const [onboardingValue, sessionValue] = await Promise.all([
    storage.getItem(STORAGE_KEYS.ONBOARDING),

    USE_MOCK ? storage.getItem(STORAGE_KEYS.SESSION) : Promise.resolve(null),
  ]);

  const onboarded = onboardingValue === 'true';

  let user: User | null = null;

  if (sessionValue) {
    try {
      const value = JSON.parse(sessionValue);

      if (
        value &&
        typeof value.name === 'string' &&
        typeof value.email === 'string'
      ) {
        user = {
          name: value.name,
          email: value.email,
          role: 'user',
        };
      }
    } catch {
      console.warn('[SessionStorage] Invalid stored session.');
    }
  }

  return {
    user,
    onboarded,
  };
}

export function storageErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
