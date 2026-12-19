import axios from 'axios';

export const getHttpStatus = (error: unknown): number | undefined =>
  axios.isAxiosError(error) ? error.response?.status : error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : undefined;

interface Options {
  /** When false, plain `Error.message` text is hidden (it may be technical) and `fallback` is used. */
  trustMessage?: boolean;
}

/** Maps any thrown value to a short message that is safe to show in the UI. */
export function getErrorMessage(error: unknown, fallback: string, { trustMessage = true }: Options = {}): string {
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
