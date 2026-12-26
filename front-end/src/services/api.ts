/**
 * Typed HTTP client for the FastAPI backend. The base URL is read from
 * config.getApiBaseUrl() on EVERY request, so a Settings change applies
 * immediately. No API keys are ever sent from the app (provider keys live in
 * the backend .env).
 *
 * Auth (real server accounts, backend /auth/*): when a session exists the
 * access token is sent as `Authorization: Bearer …` so verify/history/
 * discuss records link to the signed-in user. Tokens live in the keychain
 * (services/authTokens.ts), never AsyncStorage.
 * - Proactive refresh: an access token within 60s of expiry is refreshed
 *   BEFORE the request is sent. This is essential because optional-auth
 *   endpoints (/verify, /history) treat an expired token as anonymous
 *   rather than returning 401 — sending one would silently unlink records.
 * - 401 refresh+retry: only for idempotent methods (GET/DELETE/PATCH),
 *   exactly once. A POST is NEVER retried after a 401 (a /verify retry
 *   would re-run evidence searches and could double-create records); the
 *   proactive refresh above is what keeps POSTs authenticated.
 * - Refresh is single-flight and rotation-safe: concurrent 401s share one
 *   /auth/refresh call, and a request whose token was already rotated by
 *   another request retries with the new token without refreshing again
 *   (reusing a rotated refresh token revokes the whole token family).
 * - A definitive refresh rejection (401/403) clears the session and fires
 *   the session-expired handler so the app returns to Login. A network /
 *   timeout / 5xx refresh failure keeps the stored tokens (the session may
 *   still be valid) and surfaces the error instead of sending the request
 *   anonymously.
 *
 * Retry policy: only idempotent GETs, at most 2 retries with backoff, only on
 * network/timeout/5xx/429. A 429 Retry-After longer than the backoff cap is
 * surfaced (kind 'rate_limited') instead of silently waiting.
 */
import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { appConfig } from '../config/app';
import { getApiBaseUrl, validateApiBaseUrl } from '../config/index';
import {
  accessTokenNeedsRefresh, clearTokens, getAccessToken, getCachedTokens,
  storeTokens, AuthTokens,
} from './authTokens';

export type ApiErrorKind =
  | 'network' | 'timeout' | 'http' | 'validation'
  | 'rate_limited' | 'config' | 'cancelled';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  readonly detail?: string;
  constructor(kind: ApiErrorKind, message: string, extra?: { status?: number; retryAfterSeconds?: number; detail?: string }) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = extra?.status;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
    this.detail = extra?.detail;
  }
}

export const isApiError = (e: unknown): e is ApiError =>
  e instanceof ApiError || (e instanceof Error && e.name === 'ApiError');

/** Options every backend.ts function accepts. */
export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** GET only; default 2. Ignored for other methods. */
  retries?: number;
  /** Extra headers (e.g. Discuss device identity). Never API keys. */
  headers?: Record<string, string>;
  /**
   * 'optional' (default): attach the Bearer token when signed in.
   * 'required': same, but fail with 401 instead of sending anonymously
   *   when there is no session (e.g. GET /auth/me).
   * 'none': never attach/refresh (login, signup, refresh, password reset).
   */
  authMode?: 'optional' | 'required' | 'none';
}

/** Current access token, if signed in. Sent as Bearer by apiRequest. */
export const getAuthToken = (): string | undefined => getAccessToken();

let sessionExpiredHandler: (() => void) | null = null;
/** App registers this once: definitive session loss -> back to Login. */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

async function expireSession(): Promise<void> {
  await clearTokens();
  sessionExpiredHandler?.();
}

const sessionExpiredError = () => new ApiError(
  'http', 'Your session has expired. Please sign in again.', { status: 401 },
);

/** Throw ApiError kind 'config' if the configured backend URL is not usable. */
export function requireApi(): string {
  const base = getApiBaseUrl();
  const result = validateApiBaseUrl(base);
  if (!result.ok) {
    throw new ApiError('config', `Backend address is not usable: ${result.error} Check the backend URL in Settings.`);
  }
  return result.url;
}

export const api = axios.create({ timeout: appConfig.timing.apiTimeout });

const RELATIVE_PATH = /^\/(?!\/)[A-Za-z0-9_\-./%~]+(\?[A-Za-z0-9_\-=&%+.~]*)?$/;

api.interceptors.request.use(config => {
  // Internal flag must never reach the wire.
  delete (config as { __skipAuthRefresh?: boolean }).__skipAuthRefresh;
  // Dynamic base URL per request; only fixed relative routes are allowed, so
  // a stray absolute URL can never send app data to another origin.
  config.baseURL = requireApi();
  if (!RELATIVE_PATH.test(config.url ?? '')) {
    throw new ApiError('config', 'Invalid API endpoint rejected.');
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    // Let React Native set multipart/form-data with its boundary.
    if (config.headers) delete config.headers['Content-Type'];
  }
  return config;
});

/** Extract a readable message from a FastAPI error body: `detail` may be a
 *  string, or a 422 array of {loc, msg, type}. Exported for tests. */
export function parseFastApiDetail(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
      .map(d => {
        const loc = Array.isArray(d.loc) ? d.loc.filter(x => x !== 'body').join('.') : '';
        const msg = typeof d.msg === 'string' ? d.msg : '';
        return loc && msg ? `${loc}: ${msg}` : msg;
      })
      .filter(Boolean);
    if (parts.length) return parts.join('; ');
  }
  const message = (data as { message?: unknown }).message;
  return typeof message === 'string' && message.trim() ? message : undefined;
}

function unreachableGuidance(base: string): string {
  return `Cannot reach the VeriCheck backend at ${base}. `
    + 'Check FastAPI is running (uvicorn vericheck.backend.app:app --host 0.0.0.0 --port 8000). '
    + 'Android emulator: use http://10.0.2.2:8000. Physical phone: use your computer\'s LAN IP '
    + '(e.g. http://192.168.1.20:8000) with phone and computer on the same Wi-Fi, '
    + 'and set it under Settings → Backend URL.';
}

function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;
  const base = getApiBaseUrl();
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError;
    if (err.code === 'ERR_CANCELED' || axios.isCancel(err)) {
      return new ApiError('cancelled', 'Request cancelled.');
    }
    if (err.response) {
      const status = err.response.status;
      const detail = parseFastApiDetail(err.response.data);
      if (status === 429) {
        const retryAfter = Number(err.response.headers?.['retry-after']);
        const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined;
        return new ApiError(
          'rate_limited',
          `Too many requests to the backend. ${seconds ? `Wait about ${seconds} seconds and try again.` : 'Wait a moment and try again.'}`,
          { status, retryAfterSeconds: seconds, detail },
        );
      }
      if (status === 422) {
        return new ApiError('validation', detail ? `The backend rejected the input: ${detail}` : 'The backend rejected the input. Check the text, URL, or file and try again.', { status, detail });
      }
      if (status === 413) {
        return new ApiError('validation', detail ?? 'Input is too large for the backend (text limit 20,000 characters, file limit 10 MiB). Shorten it and try again.', { status, detail });
      }
      if (status === 404) {
        return new ApiError('http', detail ?? 'That report is no longer available on the backend.', { status, detail });
      }
      return new ApiError('http', detail ? `Backend error (HTTP ${status}): ${detail}` : `Backend error (HTTP ${status}). Try again.`, { status, detail });
    }
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || /timeout/i.test(err.message)) {
      return new ApiError('timeout', `The backend at ${base} took too long to respond. Verification can be slow when several evidence providers are configured — try again, or check the FastAPI logs.`);
    }
    return new ApiError('network', unreachableGuidance(base));
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return new ApiError('cancelled', 'Request cancelled.');
  }
  return new ApiError('network', unreachableGuidance(base));
}

const MAX_BACKOFF_MS = 2000;
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(new ApiError('cancelled', 'Request cancelled.')); return; }
  const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
  const onAbort = () => { clearTimeout(timer); cleanup(); reject(new ApiError('cancelled', 'Request cancelled.')); };
  const cleanup = () => signal?.removeEventListener?.('abort', onAbort);
  signal?.addEventListener?.('abort', onAbort);
});

function isRetryable(error: ApiError): boolean {
  if (error.kind === 'network' || error.kind === 'timeout') return true;
  if (error.kind === 'rate_limited') {
    // Honour Retry-After: only retry if the wait fits the backoff cap.
    return error.retryAfterSeconds === undefined || error.retryAfterSeconds * 1000 <= MAX_BACKOFF_MS;
  }
  return error.kind === 'http' && (error.status ?? 0) >= 500;
}

// ---------------------------------------------------------------------------
// Token refresh (single-flight, rotation-safe)
// ---------------------------------------------------------------------------

interface TokenResponseShape {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_in?: unknown;
}

/** Parse a backend token response into storable tokens. Exported for tests. */
export function tokensFromResponse(data: unknown): AuthTokens {
  const body = (data ?? {}) as TokenResponseShape;
  if (typeof body.access_token !== 'string' || !body.access_token
      || typeof body.refresh_token !== 'string' || !body.refresh_token) {
    throw new ApiError('validation', 'The backend returned an invalid session. Please sign in again.');
  }
  const expiresIn = typeof body.expires_in === 'number' && body.expires_in > 0
    ? body.expires_in : 30 * 60;
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    accessExpiresAt: Date.now() + expiresIn * 1000,
  };
}

let refreshInFlight: Promise<AuthTokens> | null = null;

/**
 * Exchange the stored refresh token for a rotated pair and persist it.
 * Concurrent callers share one request — reusing a rotated refresh token
 * would revoke the whole family server-side. On a definitive rejection
 * (401/403) the session is cleared and the expired handler fires; on
 * network/timeout/5xx the stored tokens are kept and the error propagates.
 */
export function refreshSession(): Promise<AuthTokens> {
  if (refreshInFlight) return refreshInFlight;
  const current = getCachedTokens();
  if (!current) return Promise.reject(sessionExpiredError());
  refreshInFlight = (async () => {
    try {
      const response = await api.request<unknown>({
        method: 'post',
        url: '/auth/refresh',
        data: { refresh_token: current.refreshToken },
        timeout: 15000,
        // Marker read by apiRequest logic only; stripped by the interceptor.
        ...({ __skipAuthRefresh: true } as Record<string, unknown>),
      });
      const tokens = tokensFromResponse(response.data);
      await storeTokens(tokens);
      return tokens;
    } catch (raw) {
      const error = toApiError(raw);
      if (error.status === 401 || error.status === 403) {
        await expireSession();
        throw sessionExpiredError();
      }
      throw error;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * A usable access token for callers outside apiRequest (RTK Query baseApi):
 * refreshes proactively when near expiry. Undefined when signed out.
 */
export async function getValidAccessToken(): Promise<string | undefined> {
  if (!getCachedTokens()) return undefined;
  if (accessTokenNeedsRefresh()) {
    try { await refreshSession(); } catch { return undefined; }
  }
  return getAccessToken();
}

const IDEMPOTENT_METHODS = new Set(['get', 'head', 'delete', 'patch']);

/** Perform a request and return the response body. Throws ApiError. */
export async function apiRequest<T>(config: AxiosRequestConfig & RequestOptions): Promise<T> {
  const { retries, timeoutMs, signal, authMode = 'optional', headers, ...axiosConfig } = config;
  const method = (axiosConfig.method ?? 'get').toLowerCase();
  const maxRetries = method === 'get' ? Math.min(retries ?? 2, 2) : 0;

  // Proactive refresh BEFORE sending (see header comment): never send an
  // expired/near-expiry token, and never fall back to anonymous while the
  // UI believes the user is signed in.
  if (authMode !== 'none' && getCachedTokens() && accessTokenNeedsRefresh()) {
    await refreshSession();
  }
  if (authMode === 'required' && !getCachedTokens()) throw sessionExpiredError();

  let attempt = 0;
  let authRetried = false;
  for (;;) {
    if (signal?.aborted) throw new ApiError('cancelled', 'Request cancelled.');
    const tokenUsed = authMode === 'none' ? undefined : getAccessToken();
    try {
      const response = await api.request<T>({
        ...axiosConfig,
        headers: {
          ...(headers ?? {}),
          ...(tokenUsed ? { Authorization: `Bearer ${tokenUsed}` } : {}),
        },
        signal,
        timeout: timeoutMs ?? axiosConfig.timeout ?? appConfig.timing.apiTimeout,
      });
      return response.data;
    } catch (raw) {
      const error = toApiError(raw);
      // 401 with a token attached: refresh once and retry — idempotent
      // methods only. POSTs are never replayed (see header comment).
      if (error.status === 401 && tokenUsed && !authRetried
          && IDEMPOTENT_METHODS.has(method)) {
        authRetried = true;
        const current = getAccessToken();
        if (current && current !== tokenUsed) {
          // Another request already rotated the tokens; retry with the new
          // access token instead of refreshing again (reuse = revocation).
          continue;
        }
        await refreshSession(); // throws (and expires session) on rejection
        continue;
      }
      if (error.status === 401 && tokenUsed && authRetried) {
        // Fresh token still rejected: the session is really gone.
        await expireSession();
        throw sessionExpiredError();
      }
      if (attempt >= maxRetries || !isRetryable(error)) throw error;
      const retryAfterMs = error.retryAfterSeconds ? error.retryAfterSeconds * 1000 : 0;
      const backoff = Math.min(MAX_BACKOFF_MS, Math.max(retryAfterMs, 300 * 3 ** attempt));
      attempt += 1;
      await sleep(backoff, signal);
    }
  }
}

export const apiGet = <T>(url: string, opts?: RequestOptions & { params?: Record<string, unknown> }) =>
  apiRequest<T>({ method: 'get', url, ...opts });
export const apiPost = <T>(url: string, data?: unknown, opts?: RequestOptions) =>
  apiRequest<T>({ method: 'post', url, data, ...opts });
export const apiPatch = <T>(url: string, data?: unknown, opts?: RequestOptions) =>
  apiRequest<T>({ method: 'patch', url, data, ...opts });
export const apiDelete = <T>(url: string, opts?: RequestOptions) =>
  apiRequest<T>({ method: 'delete', url, ...opts });
