import axios from 'axios';

/** HTTP status from an ApiError (services/api.ts), an AxiosError, or any
 *  object carrying a numeric `status`. Duck-typed to avoid an import cycle. */
export const getHttpStatus = (error: unknown): number | undefined =>
  axios.isAxiosError(error)
    ? error.response?.status
    : error && typeof error === 'object' && 'status' in error
        && typeof (error as { status: unknown }).status === 'number'
      ? (error as { status: number }).status
      : undefined;

const isApiErrorLike = (error: unknown): error is Error =>
  error instanceof Error && error.name === 'ApiError';

interface Options {
  /** When false, plain `Error.message` text is hidden (it may be technical) and `fallback` is used. */
  trustMessage?: boolean;
}

/** Maps any thrown value to a short message that is safe to show in the UI.
 *  ApiError messages are already user-readable (incl. backend-unreachable
 *  guidance), so they are always shown. */
export function getErrorMessage(error: unknown, fallback: string, { trustMessage = true }: Options = {}): string {
  if (isApiErrorLike(error)) return error.message;
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return error.code === 'ECONNABORTED'
        ? 'The request timed out. Please try again.'
        : 'Cannot reach the server. Check your connection.';
    }
    if (error.response.status === 429) return 'Too many attempts. Please wait and try again.';
    const body = error.response.data as { detail?: unknown; message?: unknown } | null | undefined;
    if (typeof body?.detail === 'string') return body.detail;
    if (typeof body?.message === 'string') return body.message;
    return fallback;
  }
  return trustMessage && error instanceof Error && error.message ? error.message : fallback;
}

/** Simple login error for the user. No server or technical details. */
export function loginErrorMessage(error: unknown): string {
  const status = getHttpStatus(error);
  if (status === 401) return 'Wrong email or password. Please try again.';
  if (status === 423) return 'Account is locked for a short time. Please try again later.';
  if (status === 429) return 'Too many tries. Please wait and try again.';
  if (status) return 'Login failed. Please try again.';
  return 'Cannot connect. Check your internet and try again.';
}
