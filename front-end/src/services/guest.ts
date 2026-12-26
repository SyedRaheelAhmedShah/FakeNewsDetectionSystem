/**
 * Guest mode: try the app without an account, up to 3 news searches.
 * The guest id and count are saved on the phone. The backend counts
 * the same guest id too, so clearing app data alone is not a bypass
 * for the server count (a fresh install gets a fresh id — see steps).
 */
import { getStorage } from './sessionStorage';

export const GUEST_SEARCH_LIMIT = 3;

const GUEST_ID_KEY = '@vericheck/guest-id/v1';
const GUEST_COUNT_KEY = '@vericheck/guest-searches/v1';

export class GuestLimitError extends Error {
  constructor() {
    super('Guest limit reached. Please sign up or log in to continue searching.');
    this.name = 'GuestLimitError';
  }
}

export function isGuestLimitError(error: unknown): boolean {
  if (error instanceof GuestLimitError) return true;
  const e = error as { status?: number; detail?: string; message?: string };
  return e?.status === 403
    && `${e.detail ?? ''} ${e.message ?? ''}`.includes('guest_limit_reached');
}

/** Pure helper, easy to test. */
export function guestCanSearch(used: number): boolean {
  return used < GUEST_SEARCH_LIMIT;
}

function newGuestId(): string {
  return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function getGuestId(): Promise<string> {
  const storage = await getStorage();
  const saved = await storage.getItem(GUEST_ID_KEY);
  if (saved) return saved;
  const id = newGuestId();
  await storage.setItem(GUEST_ID_KEY, id);
  return id;
}

export async function getGuestSearchesUsed(): Promise<number> {
  const storage = await getStorage();
  const saved = Number(await storage.getItem(GUEST_COUNT_KEY));
  return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
}

/** Call before a guest search. Throws GuestLimitError after 3 searches. */
export async function checkGuestCanSearch(): Promise<void> {
  if (!guestCanSearch(await getGuestSearchesUsed())) {
    throw new GuestLimitError();
  }
}

/** Call after a guest search succeeds. */
export async function recordGuestSearch(): Promise<number> {
  const storage = await getStorage();
  const next = (await getGuestSearchesUsed()) + 1;
  await storage.setItem(GUEST_COUNT_KEY, String(next));
  return next;
}
