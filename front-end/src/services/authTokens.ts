/**
 * Secure token storage for real server auth (backend /auth/*).
 *
 * Access + refresh tokens live ONLY in react-native-keychain (Android
 * Keystore / iOS Keychain) as one JSON record — never in AsyncStorage
 * plaintext, and the user's password is never stored anywhere.
 * The access token + its expiry are also cached in memory for the API
 * client; the refresh token is read from memory only for refresh/logout.
 *
 * The native module is lazy-required (like AsyncStorage elsewhere) so this
 * file stays importable in Jest/Node and an unlinked native module produces
 * an honest, actionable error instead of a startup crash. If keychain is
 * unavailable we throw — we never silently fall back to plaintext storage.
 */

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires (from backend expires_in). */
  accessExpiresAt: number;
}

const KEYCHAIN_SERVICE = 'com.vericheck.auth';
/** Refresh proactively when the access token has less than this left. */
export const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

export class SecureStorageUnavailableError extends Error {
  constructor() {
    super(
      'Secure storage (react-native-keychain) is unavailable, so the session '
      + 'cannot be saved safely. Rebuild the app (npm run android) so the '
      + 'native module is linked, then sign in again.',
    );
    this.name = 'SecureStorageUnavailableError';
  }
}

interface KeychainModule {
  ACCESSIBLE?: { WHEN_UNLOCKED?: string };
  setGenericPassword: (
    username: string,
    password: string,
    options?: { service?: string; accessible?: string },
  ) => Promise<unknown>;
  getGenericPassword: (
    options?: { service?: string },
  ) => Promise<false | { username: string; password: string }>;
  resetGenericPassword: (options?: { service?: string }) => Promise<boolean>;
}

function keychain(): KeychainModule {
  let mod: KeychainModule | undefined;
  try {
    // Lazy require: native module; must not be touched at import time.
    mod = require('react-native-keychain') as KeychainModule;
  } catch {
    throw new SecureStorageUnavailableError();
  }
  if (!mod
      || typeof mod.setGenericPassword !== 'function'
      || typeof mod.getGenericPassword !== 'function'
      || typeof mod.resetGenericPassword !== 'function') {
    throw new SecureStorageUnavailableError();
  }
  return mod;
}

let cached: AuthTokens | null = null;

/** In-memory tokens (null when signed out / not yet restored). */
export function getCachedTokens(): AuthTokens | null {
  return cached;
}

export function getAccessToken(): string | undefined {
  return cached?.accessToken;
}

/** True when there is an access token close enough to expiry to refresh
 *  BEFORE sending a request. This matters because optional-auth endpoints
 *  (/verify, /history) treat an expired token as anonymous instead of
 *  returning 401 — sending one would silently unlink the record. */
export function accessTokenNeedsRefresh(now: number = Date.now()): boolean {
  return !!cached && cached.accessExpiresAt - now <= ACCESS_TOKEN_REFRESH_SKEW_MS;
}

/** Persist rotated/new tokens to the keychain and cache them in memory.
 *  Throws SecureStorageUnavailableError if the native module is missing;
 *  callers must not pretend a session was saved in that case. */
export async function storeTokens(tokens: AuthTokens): Promise<void> {
  const kc = keychain();
  const options: { service: string; accessible?: string } = { service: KEYCHAIN_SERVICE };
  if (kc.ACCESSIBLE?.WHEN_UNLOCKED) options.accessible = kc.ACCESSIBLE.WHEN_UNLOCKED;
  const result = await kc.setGenericPassword(
    'vericheck-session',
    JSON.stringify(tokens),
    options,
  );
  if (result === false) throw new SecureStorageUnavailableError();
  cached = tokens;
}

/** Load tokens from the keychain into memory. Returns null when there is no
 *  stored session (or the stored record is unreadable/corrupt). Throws only
 *  when secure storage itself is unavailable. */
export async function loadTokens(): Promise<AuthTokens | null> {
  const kc = keychain();
  const saved = await kc.getGenericPassword({ service: KEYCHAIN_SERVICE });
  if (!saved || typeof saved.password !== 'string') {
    cached = null;
    return null;
  }
  try {
    const parsed = JSON.parse(saved.password) as Partial<AuthTokens>;
    if (typeof parsed.accessToken === 'string' && parsed.accessToken
        && typeof parsed.refreshToken === 'string' && parsed.refreshToken
        && typeof parsed.accessExpiresAt === 'number'
        && Number.isFinite(parsed.accessExpiresAt)) {
      cached = {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        accessExpiresAt: parsed.accessExpiresAt,
      };
      return cached;
    }
  } catch { /* corrupt record: treated as no session below */ }
  cached = null;
  return null;
}

/** Clear tokens from memory and the keychain. Memory is always cleared;
 *  keychain failure is swallowed only after that (nothing else can be done,
 *  and the refresh token is revoked server-side on logout where possible). */
export async function clearTokens(): Promise<void> {
  cached = null;
  try {
    await keychain().resetGenericPassword({ service: KEYCHAIN_SERVICE });
  } catch { /* memory already cleared */ }
}

/** Test hook: set/clear the in-memory cache without touching the keychain. */
export function setCachedTokensForTests(tokens: AuthTokens | null): void {
  cached = tokens;
}
