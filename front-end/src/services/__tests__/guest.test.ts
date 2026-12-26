import { guestCanSearch, isGuestLimitError, GuestLimitError, GUEST_SEARCH_LIMIT } from '../guest';

describe('guest limit', () => {
  it('allows 3 searches, then blocks', () => {
    expect(GUEST_SEARCH_LIMIT).toBe(3);
    expect(guestCanSearch(0)).toBe(true);
    expect(guestCanSearch(2)).toBe(true);
    expect(guestCanSearch(3)).toBe(false);
    expect(guestCanSearch(4)).toBe(false);
  });
  it('recognises local and backend limit errors', () => {
    expect(isGuestLimitError(new GuestLimitError())).toBe(true);
    expect(isGuestLimitError({ status: 403, detail: 'guest_limit_reached: x' })).toBe(true);
    expect(isGuestLimitError(new Error('network'))).toBe(false);
  });
});
