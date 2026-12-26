import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Optional local app code (4-6 digits), stored only on this device.
 * There is no app-lock screen yet, so this code is only checked when
 * the user changes or removes it. It is never sent to the backend.
 * Only a salted hash is stored, never the code itself.
 */
const APP_CODE_KEY = 'vericheck.appCode.v1';

function hashCode(code: string, salt: string): string {
  // Simple local hash. This only avoids storing the plain code on the
  // device; it is not a substitute for a real app lock.
  let hash = 5381;
  const text = `${salt}:${code}`;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16);
}

async function readSaved(): Promise<{ salt: string; hash: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(APP_CODE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { salt?: unknown; hash?: unknown };
    if (typeof saved.salt === 'string' && typeof saved.hash === 'string') {
      return { salt: saved.salt, hash: saved.hash };
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidAppCode(code: string): boolean {
  return /^\d{4,6}$/.test(code);
}

export async function hasAppCode(): Promise<boolean> {
  return (await readSaved()) !== null;
}

async function checkCurrent(currentCode: string): Promise<void> {
  const saved = await readSaved();
  if (!saved) return;
  if (hashCode(currentCode, saved.salt) !== saved.hash) {
    throw new Error('Current code is wrong.');
  }
}

export async function saveAppCode(currentCode: string, newCode: string): Promise<void> {
  if (!isValidAppCode(newCode)) {
    throw new Error('Code must be 4 to 6 digits.');
  }
  await checkCurrent(currentCode);
  const salt = Math.random().toString(36).slice(2, 10);
  await AsyncStorage.setItem(
    APP_CODE_KEY,
    JSON.stringify({ salt, hash: hashCode(newCode, salt) }),
  );
}

export async function removeAppCode(currentCode: string): Promise<void> {
  await checkCurrent(currentCode);
  await AsyncStorage.removeItem(APP_CODE_KEY);
}
