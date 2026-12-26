/**
 * Account-sync wiring tests: bookmarks / preferences / notifications
 * against a mocked HTTP adapter. No network, no fabricated data.
 */
import { setApiBaseUrl } from '../../config';
import { api } from '../api';
import {
  fetchServerBookmarks, fetchServerNotifications,
  markServerNotificationRead, syncBookmark, syncPreferences,
} from '../accountSync';
import { clearTokens, setCachedTokensForTests } from '../authTokens';

interface RecordedCall {
  method: string;
  url: string;
  data: unknown;
  authorization?: string;
}

let calls: RecordedCall[] = [];
let responder: (call: RecordedCall) => unknown = () => ({});

beforeAll(async () => {
  await setApiBaseUrl('https://api.example.com');
  api.defaults.adapter = async config => {
    const data = typeof config.data === 'string' && config.data
      ? JSON.parse(config.data) : config.data;
    const headers = (config.headers ?? {}) as Record<string, string>;
    const call: RecordedCall = {
      method: (config.method ?? 'get').toLowerCase(),
      url: config.url ?? '',
      data,
      authorization: headers.Authorization ?? headers.authorization,
    };
    calls.push(call);
    return {
      data: responder(call), status: 200, statusText: 'OK',
      headers: {}, config,
    } as never;
  };
});

beforeEach(() => {
  calls = [];
  responder = () => ({});
  setCachedTokensForTests({
    accessToken: 'access-1', refreshToken: 'refresh-1',
    accessExpiresAt: Date.now() + 30 * 60 * 1000,
  });
});

afterAll(async () => { await clearTokens(); });

describe('bookmarks sync', () => {
  it('fetches and maps server bookmarks with Bearer auth', async () => {
    responder = () => ({
      count: 1,
      items: [{
        bookmark_id: 'b1', verification_id: 'rep-1',
        created_at: '2026-12-21T10:00:00Z',
        input_text_preview: 'Pakistan won…', verdict_label: 'Unverified',
      }],
    });
    const items = await fetchServerBookmarks();
    expect(items).toEqual([{
      verificationId: 'rep-1', createdAt: '2026-12-21T10:00:00Z',
      inputTextPreview: 'Pakistan won…', verdictLabel: 'Unverified',
    }]);
    expect(calls[0].method).toBe('get');
    expect(calls[0].url).toBe('/bookmarks');
    expect(calls[0].authorization).toBe('Bearer access-1');
  });

  it('posts to add and deletes to remove a bookmark', async () => {
    await syncBookmark('rep-1', true);
    await syncBookmark('rep-1', false);
    expect(calls.map(c => `${c.method} ${c.url}`)).toEqual([
      'post /bookmarks/rep-1', 'delete /bookmarks/rep-1',
    ]);
  });

  it('rejects malformed bookmark payloads instead of guessing', async () => {
    responder = () => ({ nope: true });
    await expect(fetchServerBookmarks()).rejects.toThrow(/invalid bookmarks/);
  });
});

describe('preferences sync', () => {
  it('patches theme/notifications/radius/settings to the account', async () => {
    await syncPreferences({
      theme: 'dark', notificationsEnabled: false, nearbyRadiusKm: 25,
      settings: { language: 'ur' },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('patch');
    expect(calls[0].url).toBe('/auth/me/preferences');
    expect(calls[0].data).toEqual({
      theme: 'dark', notifications_enabled: false,
      nearby_radius_km: 25, settings: { language: 'ur' },
    });
  });
});

describe('notifications sync', () => {
  it('fetches, maps, and marks notifications read', async () => {
    responder = call => (call.method === 'get'
      ? {
        count: 1,
        items: [{
          id: 'n1', type: 'report', title: 'Report ready', body: 'Done',
          is_read: false, created_at: '2026-12-21T11:00:00Z',
        }],
      }
      : { read: true, id: 'n1' });
    const items = await fetchServerNotifications();
    expect(items[0]).toMatchObject({ id: 'n1', title: 'Report ready', isRead: false });
    await markServerNotificationRead('n1');
    expect(calls.map(c => `${c.method} ${c.url}`)).toEqual([
      'get /notifications', 'post /notifications/n1/read',
    ]);
  });
});
