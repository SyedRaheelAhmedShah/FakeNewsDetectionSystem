/**
 * Single documented place for backend connection + auth-mode configuration.
 *
 * Backend: the FastAPI service in ~/workspace/vericheck-ai (routes: /health,
 * /models, /predict, /extract-claims, /search, /news/top-headlines, /verify,
 * /verify/file, /verify/url, /extract, /extract/url, /report/{id}, /history,
 * /auth/signup, /auth/login, /auth/refresh, /auth/logout, /auth/me,
 * /auth/change-password, /auth/forgot-password, /auth/reset-password).
 * It needs NO API key from the app — provider keys live only in the backend
 * .env. Never put a key in this file or anywhere in the frontend.
 *
 * Base URL resolution order:
 *   1. User override saved in Settings (persisted in AsyncStorage, applied
 *      via setApiBaseUrl / loadPersistedApiBaseUrl).
 *   2. runtimeConfig.apiBaseUrl (generated default, see ./runtime.ts).
 *   3. http://10.0.2.2:8000 (Android emulator -> host machine).
 * Physical device: set the dev machine's LAN IP in Settings, e.g.
 * http://192.168.1.20:8000, and run uvicorn with --host 0.0.0.0 --port 8000.
 * iOS simulator: http://localhost:8000. Production must be HTTPS.
 *
 * Auth: real server accounts. Login/signup call /auth/*, tokens are stored
 * in the device keychain (services/authTokens.ts), and the API client sends
 * `Authorization: Bearer …` with proactive refresh (services/api.ts).
 * There is no OTP: the backend has none. Password reset is token-by-email
 * (requires backend SMTP; see services/authService.ts).
 */
import { runtimeConfig } from './runtime';

/** @deprecated Auth is real server auth now; kept false for old imports. */
export const LOCAL_AUTH = false;
/** @deprecated No mock/local auth preview exists anymore. */
export const USE_MOCK = false;

export const BACKEND_URL_STORAGE_KEY = '@vericheck/backend-url/v1';
export const FALLBACK_API_BASE_URL = 'http://10.0.2.2:8000';

const isDevBuild = (): boolean =>
  (globalThis as { __DEV__?: unknown }).__DEV__ === true;

export type ApiBaseUrlValidation =
  | { ok: true; url: string }
  | { ok: false; error: string };

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

function ipv4Parts(host: string): number[] | null {
  const m = IPV4.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every(p => p >= 0 && p <= 255) ? parts : null;
}

/** Hosts allowed over plain HTTP in a dev build: loopback, the Android
 *  emulator host alias, and RFC1918 private LAN ranges (physical device). */
function isDevHttpHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '10.0.2.2') return true;
  const p = ipv4Parts(h);
  if (!p) return false;
  if (p[0] === 10) return true; // 10.0.0.0/8
  if (p[0] === 192 && p[1] === 168) return true; // 192.168.0.0/16
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true; // 172.16.0.0/12
  return false;
}

/**
 * Validate a user-entered backend origin. Rules:
 * - HTTPS is allowed anywhere; HTTP only in dev builds and only for
 *   localhost / 127.0.0.1 / 10.0.2.2 / private LAN (192.168.x, 10.x,
 *   172.16-31.x).
 * - Origin only: no path (a trailing "/" is stripped), query, fragment, or
 *   embedded credentials.
 * Pure and dependency-free so it can be unit-tested outside React Native.
 */
export function validateApiBaseUrl(
  input: unknown,
  options?: { isDev?: boolean },
): ApiBaseUrlValidation {
  const isDev = options?.isDev ?? isDevBuild();
  if (typeof input !== 'string' || !input.trim()) {
    return { ok: false, error: 'Enter the backend address, e.g. http://10.0.2.2:8000 (emulator) or https://your-server.example.' };
  }
  const raw = input.trim().replace(/\/+$/, '');
  // Manual parse: no reliance on a URL polyfill being present.
  const m = /^(https?):\/\/([^/?#@\s]+)$/i.exec(raw);
  if (!m) {
    return { ok: false, error: 'Use an origin only, like http://192.168.1.20:8000 or https://your-server.example — no path, query, or credentials.' };
  }
  const scheme = m[1].toLowerCase();
  const authority = m[2];
  const portMatch = /:(\d+)$/.exec(authority);
  const host = portMatch ? authority.slice(0, -portMatch[0].length) : authority;
  const port = portMatch ? Number(portMatch[1]) : null;
  if (authority.includes(':') && !portMatch) {
    return { ok: false, error: 'The port must be a number, e.g. :8000.' };
  }
  if (port !== null && (port < 1 || port > 65535)) {
    return { ok: false, error: 'The port must be between 1 and 65535.' };
  }
  const looksLikeIpv4 = /^[0-9.]+$/.test(host);
  if ((looksLikeIpv4 && !ipv4Parts(host)) || (!looksLikeIpv4 && !HOSTNAME.test(host))) {
    return { ok: false, error: `"${host}" is not a valid host name or IP address.` };
  }
  if (scheme === 'http') {
    if (!isDev) {
      return { ok: false, error: 'Plain HTTP is only allowed in development builds. Use an HTTPS backend address.' };
    }
    if (!isDevHttpHost(host)) {
      return { ok: false, error: 'Plain HTTP is only allowed for localhost, 10.0.2.2 (Android emulator), or a private LAN address (192.168.x.x, 10.x.x.x, 172.16-31.x.x). Use HTTPS for anything else.' };
    }
  }
  return { ok: true, url: `${scheme}://${host.toLowerCase()}${port !== null ? `:${port}` : ''}` };
}

function defaultApiBaseUrl(): string {
  const fromRuntime = validateApiBaseUrl(runtimeConfig.apiBaseUrl, { isDev: true });
  return fromRuntime.ok ? fromRuntime.url : FALLBACK_API_BASE_URL;
}

export const DEFAULT_API_BASE_URL = defaultApiBaseUrl();
/**
 * @deprecated Snapshot of the default only — it does not follow the user's
 * Settings override. Use getApiBaseUrl() for every request.
 */
export const API_BASE_URL = DEFAULT_API_BASE_URL;

let currentApiBaseUrl = DEFAULT_API_BASE_URL;

/** The backend origin every request must use right now. */
export function getApiBaseUrl(): string {
  return currentApiBaseUrl;
}

async function storage() {
  // Lazy require: keeps this module importable in plain Jest/Node tests and
  // avoids touching the native module at import time.
  const mod = require('@react-native-async-storage/async-storage') as typeof import('@react-native-async-storage/async-storage');
  return mod.default ?? mod;
}

/**
 * Validate, apply, and persist a user-entered backend URL. Pass null/'' to
 * reset to the default. The in-memory value changes synchronously (before
 * persistence completes) so the next request already uses it. Throws an
 * Error with a user-readable message when the URL is invalid.
 * Returns the URL now in effect.
 */
export async function setApiBaseUrl(input: string | null): Promise<string> {
  if (input === null || input.trim() === '') {
    currentApiBaseUrl = DEFAULT_API_BASE_URL;
    try { await (await storage()).removeItem(BACKEND_URL_STORAGE_KEY); } catch { /* in-memory value still applied */ }
    return currentApiBaseUrl;
  }
  const result = validateApiBaseUrl(input);
  if (!result.ok) throw new Error(result.error);
  currentApiBaseUrl = result.url;
  try { await (await storage()).setItem(BACKEND_URL_STORAGE_KEY, result.url); } catch { /* in-memory value still applied */ }
  return currentApiBaseUrl;
}

/**
 * Load the persisted Settings override (if any and still valid) and apply it.
 * Call once at startup, before the first backend request. Never throws;
 * returns the URL now in effect.
 */
export async function loadPersistedApiBaseUrl(): Promise<string> {
  try {
    const saved = await (await storage()).getItem(BACKEND_URL_STORAGE_KEY);
    if (saved) {
      const result = validateApiBaseUrl(saved);
      if (result.ok) currentApiBaseUrl = result.url;
    }
  } catch { /* keep default */ }
  return currentApiBaseUrl;
}
