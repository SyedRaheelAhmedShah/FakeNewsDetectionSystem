/**
 * Simple server status for Guest/User.
 * Green = server available. Yellow = busy (check taking long, or the
 * server answered slowly). Red = server down / unreachable / offline.
 * No provider or model details are shown to Guest/User.
 */
export type ServerStatus = 'available' | 'busy' | 'down';

/** A health check slower than this counts as "busy". */
export const SERVER_BUSY_MS = 2500;

export const SERVER_STATUS_COLORS: Record<ServerStatus, string> = {
  available: '#1FA855',
  busy: '#E8A13A',
  down: '#D64545',
};

export const SERVER_STATUS_MESSAGES: Record<ServerStatus, string> = {
  available: 'Server is available.',
  busy: 'Server is busy. Please wait a little.',
  down: 'Server is down or off. Please check your internet and try again.',
};

export const OFFLINE_MESSAGE =
  'No internet connection. Please turn on the internet first, then try again.';

/** Pure helper, easy to test. */
export function serverStatusFromCheck(check: {
  ok: boolean;
  ms?: number;
  checking?: boolean;
}): ServerStatus {
  if (check.checking) return 'busy';
  if (!check.ok) return 'down';
  if (typeof check.ms === 'number' && check.ms > SERVER_BUSY_MS) return 'busy';
  return 'available';
}

/** True when a request failed because there is no connection. */
export function isOfflineError(error: unknown): boolean {
  const e = error as { kind?: string; message?: string };
  if (e?.kind === 'network') return true;
  return /network error|no internet|offline/i.test(e?.message ?? '');
}
