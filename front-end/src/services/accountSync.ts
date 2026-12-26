/**
 * Account sync for bookmarks, preferences, and notifications.
 *
 * Backend contract (real server accounts, Bearer required):
 * - GET    /bookmarks                      -> {count, items:[{verification_id,...}]}
 * - POST   /bookmarks/{verification_id}    -> {bookmarked:true,...} (idempotent)
 * - DELETE /bookmarks/{verification_id}    -> {bookmarked:false,...} (idempotent)
 * - PATCH  /auth/me/preferences            -> updated user
 * - GET    /notifications                  -> {count, items:[{id,type,title,body,is_read,created_at}]}
 * - POST   /notifications/{id}/read        -> {read:true,id}
 *
 * Honesty rules: local bookmarks/preferences remain the offline source the
 * UI reads; server sync is best-effort on top. A failed sync (offline,
 * demo/local-only report the server does not know -> 404) never removes
 * the local bookmark and is reported to the caller, not hidden as success.
 * No push delivery exists; notifications here are in-app records only.
 */
import { apiDelete, apiGet, apiPatch, apiPost } from './api';

const TIMEOUT_MS = 20000;
const enc = encodeURIComponent;

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v : null;

export interface ServerBookmark {
  verificationId: string;
  createdAt: string | null;
  inputTextPreview: string | null;
  verdictLabel: string | null;
}

export function mapBookmarks(raw: unknown): ServerBookmark[] {
  const list = record(raw) && Array.isArray(raw.items) ? raw.items : null;
  if (!list) throw new Error('Backend returned invalid bookmarks.');
  return list
    .filter(record)
    .map(item => ({
      verificationId: str(item.verification_id) ?? '',
      createdAt: str(item.created_at),
      inputTextPreview: str(item.input_text_preview),
      verdictLabel: str(item.verdict_label) ?? str(item.verdict),
    }))
    .filter(item => item.verificationId);
}

/** GET /bookmarks — server bookmark ids for the signed-in user. */
export async function fetchServerBookmarks(): Promise<ServerBookmark[]> {
  const data = await apiGet<unknown>('/bookmarks', {
    authMode: 'required', timeoutMs: TIMEOUT_MS,
  });
  return mapBookmarks(data);
}

/** POST or DELETE /bookmarks/{id}. Throws on failure (caller keeps local). */
export async function syncBookmark(
  verificationId: string,
  bookmarked: boolean,
): Promise<void> {
  const id = (verificationId ?? '').trim();
  if (!id) throw new Error('Missing report id.');
  if (bookmarked) {
    await apiPost<unknown>(`/bookmarks/${enc(id)}`, {}, {
      authMode: 'required', timeoutMs: TIMEOUT_MS,
    });
  } else {
    await apiDelete<unknown>(`/bookmarks/${enc(id)}`, {
      authMode: 'required', timeoutMs: TIMEOUT_MS,
    });
  }
}

export interface PreferencesSync {
  theme?: string;
  notificationsEnabled?: boolean;
  nearbyRadiusKm?: number;
  /** Extra app settings blob stored server-side as settings_json. */
  settings?: Record<string, unknown>;
}

/** PATCH /auth/me/preferences. Throws on failure. */
export async function syncPreferences(prefs: PreferencesSync): Promise<void> {
  const body: Record<string, unknown> = {};
  if (prefs.theme) body.theme = prefs.theme;
  if (typeof prefs.notificationsEnabled === 'boolean') {
    body.notifications_enabled = prefs.notificationsEnabled;
  }
  if (typeof prefs.nearbyRadiusKm === 'number' && Number.isFinite(prefs.nearbyRadiusKm)) {
    body.nearby_radius_km = prefs.nearbyRadiusKm;
  }
  if (prefs.settings) body.settings = prefs.settings;
  if (!Object.keys(body).length) return;
  await apiPatch<unknown>('/auth/me/preferences', body, {
    authMode: 'required', timeoutMs: TIMEOUT_MS,
  });
}

export interface ServerNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string | null;
  reportId: string | null;
  commentId: string | null;
  newsPreview: string;
}

export function mapNotifications(raw: unknown): ServerNotification[] {
  const list = record(raw) && Array.isArray(raw.items) ? raw.items : null;
  if (!list) throw new Error('Backend returned invalid notifications.');
  return list
    .filter(record)
    .map(item => ({
      id: str(item.id) ?? '',
      type: str(item.type) ?? 'system',
      title: str(item.title) ?? '',
      body: str(item.body) ?? '',
      isRead: item.is_read === true,
      createdAt: str(item.created_at),
      reportId: record(item.data) ? str(item.data.report_id) : null,
      commentId: record(item.data) ? str(item.data.comment_id) : null,
      newsPreview: record(item.data) ? str(item.data.news_preview) ?? '' : '',
    }))
    .filter(item => item.id && item.title);
}

/** GET /notifications — in-app notification records (not push). */
export async function fetchServerNotifications(
  limit = 50,
): Promise<ServerNotification[]> {
  const data = await apiGet<unknown>('/notifications', {
    authMode: 'required', timeoutMs: TIMEOUT_MS,
    params: { limit: Math.min(Math.max(Math.round(limit) || 50, 1), 100) },
  });
  return mapNotifications(data);
}

/** POST /notifications/{id}/read. Throws on failure. */
export async function markServerNotificationRead(id: string): Promise<void> {
  const clean = (id ?? '').trim();
  if (!clean) throw new Error('Missing notification id.');
  await apiPost<unknown>(`/notifications/${enc(clean)}/read`, {}, {
    authMode: 'required', timeoutMs: TIMEOUT_MS,
  });
}

/** POST /me/push-token — save this phone's FCM token for the account. */
export async function registerPushToken(token: string): Promise<void> {
  await apiPost<unknown>('/me/push-token',
    { token, platform: 'android' },
    { authMode: 'required', timeoutMs: TIMEOUT_MS });
}

/**
 * Phone push setup (v9). Works only after Firebase is added to the
 * Android app (@react-native-firebase/app + messaging and
 * google-services.json -- see REPLY-NOTIFICATION-V9-STEPS.txt).
 * Until then the native module is absent and this quietly does
 * nothing; in-app notifications keep working. Never crashes the app.
 */
export async function tryRegisterForPush(): Promise<boolean> {
  try {
    // Optional native module: not installed until Firebase setup.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const messaging = require('@react-native-firebase/messaging').default;
    const status = await messaging().requestPermission();
    if (!status) return false;
    const token = await messaging().getToken();
    if (!token) return false;
    await registerPushToken(token);
    return true;
  } catch {
    return false;
  }
}
