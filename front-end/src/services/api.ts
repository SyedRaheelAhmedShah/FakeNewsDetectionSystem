/**
 * Typed HTTP client for the FastAPI backend. The base URL is read from
 * config.getApiBaseUrl() on EVERY request, so a Settings change applies
 * immediately. No API keys are ever sent from the app (provider keys live in
 * the backend .env) and the backend has no auth, so no Authorization header
 * is attached — getAuthToken/setAuthToken remain only for legacy callers.
 *
 * Retry policy: only idempotent GETs, at most 2 retries with backoff, only on
 * network/timeout/5xx/429. A 429 Retry-After longer than the backoff cap is
 * surfaced (kind 'rate_limited') instead of silently waiting. POST/DELETE
 * are never retried automatically (a /verify retry would re-run searches).
 */
import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { appConfig } from '../config/app';
import { getApiBaseUrl, validateApiBaseUrl } from '../config/index';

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
}

let authToken: string | undefined;
/** @deprecated Backend has no auth; kept for legacy callers. Not sent. */
export const getAuthToken = () => authToken;
/** @deprecated Backend has no auth; kept for legacy callers. Not sent. */
export const setAuthToken = (token?: string) => { authToken = token; };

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

/** Perform a request and return the response body. Throws ApiError. */
export async function apiRequest<T>(config: AxiosRequestConfig & RequestOptions): Promise<T> {
  const { retries, timeoutMs, signal, ...axiosConfig } = config;
  const method = (axiosConfig.method ?? 'get').toLowerCase();
  const maxRetries = method === 'get' ? Math.min(retries ?? 2, 2) : 0;
  let attempt = 0;
  for (;;) {
    if (signal?.aborted) throw new ApiError('cancelled', 'Request cancelled.');
    try {
      const response = await api.request<T>({
        ...axiosConfig,
        signal,
        timeout: timeoutMs ?? axiosConfig.timeout ?? appConfig.timing.apiTimeout,
      });
      return response.data;
    } catch (raw) {
      const error = toApiError(raw);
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
export const apiDelete = <T>(url: string, opts?: RequestOptions) =>
  apiRequest<T>({ method: 'delete', url, ...opts });
