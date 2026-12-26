import { Alert } from 'react-native';
import {
  BACKEND_URL_STORAGE_KEY, getApiBaseUrl, loadPersistedApiBaseUrl,
  setApiBaseUrl, validateApiBaseUrl,
} from '../config';
import { appConfig } from '../config/app';
import { DEFAULT_WEIGHTS, LANGUAGES } from '../constants';
import { getStorage } from './sessionStorage';
import { draftKey, restoreChat } from '../store/slices/chatSlice';
import { store } from '../store';
import { HISTORY_FILTERS, restoreHistory } from '../store/slices/historySlice';
import type { HistoryFilter } from '../store/slices/historySlice';
import { restorePreferences, DEFAULT_NOTIFICATION_PREFS } from '../store/slices/settingsSlice';
import type { NotificationKey } from '../store/slices/settingsSlice';
import { fetchReports } from './reportDatabase';
import { fetchServerBookmarks, syncBookmark, syncPreferences } from './accountSync';
import type { Analysis, Weights } from '../types';
import { DISCUSS_LANGUAGES, RADIUS_OPTIONS_KM } from '../types/discuss';
import type { DiscussLanguage, RadiusKm } from '../types/discuss';
import type { Message } from './chatService';

const PREF = '@vericheck/preferences/v1';
const historyKey = (email: string) => '@vericheck/history/v1/' + encodeURIComponent(email.trim().toLowerCase());
const chatKey = (email: string) => historyKey(email) + '/chat';
const draftStorageKey = (email: string) => historyKey(email) + '/drafts';
let pending = Promise.resolve();
let failure: unknown;
const queued = new Map<string, unknown>();

// Coalesce rapidly changing inputs, and serialize writes so older snapshots cannot
// overwrite newer ones. Drafts are separate from the larger report/message cache.
function enqueue(key: string, value: unknown) {
  const scheduled = queued.has(key);
  queued.set(key, value);
  if (scheduled) return;
  pending = pending.then(async () => {
    const snapshot = queued.get(key);
    queued.delete(key);
    const storage = await getStorage();
    await storage.setItem(key, JSON.stringify(snapshot));
  }).catch(e => {
    if (!failure) {
      console.warn('Local persistence failed');
      Alert.alert('Storage error', 'Recent changes may not be saved.');
    }
    failure = e;
  });
}

export async function flushPersistence() {
  let current: Promise<void>;
  do { current = pending; await current; } while (current !== pending);
  if (failure) { const error = failure; failure = undefined; throw error; }
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown): v is string => typeof v === 'string';
const safeId = (v: unknown): v is string => text(v) && !!v && !['__proto__', 'constructor', 'prototype'].includes(v);
const stringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const choose = <T extends string>(v: unknown, choices: readonly T[], fallback: T): T =>
  text(v) && choices.some(c => c === v) ? v as T : fallback;
function parseObject(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try { const parsed: unknown = JSON.parse(raw); return record(parsed) ? parsed : {}; }
  catch { console.warn('Invalid local storage record'); return {}; }
}
export function parseNotificationPrefs(value: unknown) {
  const prefs = { ...DEFAULT_NOTIFICATION_PREFS };
  if (record(value)) for (const key of Object.keys(prefs) as NotificationKey[]) {
    const setting = value[key];
    if (typeof setting === 'boolean') prefs[key] = setting;
  }
  return prefs;
}
function parseWeights(value: unknown): Weights {
  const weights = { ...DEFAULT_WEIGHTS };
  if (record(value)) for (const key of Object.keys(weights) as (keyof Weights)[]) {
    const weight = value[key];
    if (finite(weight) && weight >= 0 && weight <= 100) weights[key] = weight;
  }
  return weights;
}
export async function loadPreferences() {
  const storage = await getStorage();
  const p = parseObject(await storage.getItem(PREF));
  // Backend URL: dedicated persisted override wins; fall back to the copy in
  // preferences, then the generated default. Applied before first request.
  let backendUrl = await loadPersistedApiBaseUrl();
  const hasDedicatedOverride = !!(await storage.getItem(BACKEND_URL_STORAGE_KEY));
  if (!hasDedicatedOverride && text(p.backendUrl) && p.backendUrl !== backendUrl) {
    const fromPrefs = validateApiBaseUrl(p.backendUrl);
    if (fromPrefs.ok) backendUrl = await setApiBaseUrl(fromPrefs.url);
  }
  store.dispatch(restorePreferences({
    theme: choose(p.theme, appConfig.themes, 'light'),
    language: choose(p.language, LANGUAGES.map(l => l.code), 'en'),
    notifications: p.notifications === true,
    city: choose(p.city, appConfig.cities, 'All'),
    autoVerify: p.autoVerify === true,
    homeCategory: choose(p.homeCategory, appConfig.categories, 'All'),
    notificationPrefs: parseNotificationPrefs(p.notificationPrefs),
    weights: parseWeights(p.weights),
    backendUrl,
    chatLanguage: choose<DiscussLanguage>(p.chatLanguage, DISCUSS_LANGUAGES.map(l => l.code), 'auto'),
    defaultRadiusKm: (RADIUS_OPTIONS_KM as readonly number[]).includes(p.defaultRadiusKm as number)
      ? (p.defaultRadiusKm as RadiusKm)
      : 10,
    translationMode: p.translationMode === 'auto' ? 'auto' : 'manual',
    followedReportIds: Array.isArray(p.followedReportIds)
      ? p.followedReportIds.filter((id): id is string => safeId(id)).slice(0, 100)
      : [],
  }));
}
export async function clearStoredHistory(email: string) {
  // Ordered after outstanding writes. A subsequent login waits for the deletion.
  const task = pending.then(async () => {
    const storage = await getStorage();
    await Promise.all([historyKey(email), chatKey(email), draftStorageKey(email)].map(key => storage.removeItem(key)));
  });
  pending = task.catch(() => {});
  await task;
}

/** Light structural check of a cached backend report (adapter output). */
function validReport(v: unknown): boolean {
  return record(v) && safeId(v.verificationId)
    && ['LIKELY_REAL', 'LIKELY_FALSE', 'UNVERIFIED'].includes(String(v.verdict))
    && Array.isArray(v.evidence) && Array.isArray(v.claims)
    && record(v.model) && text(v.explanation);
}
function validAnalysis(v: unknown): v is Analysis {
  return record(v) && safeId(v.id) && text(v.text) && finite(v.ts) && finite(v.score)
    && ['demo', 'classified', 'verified', 'insufficient-evidence'].includes(String(v.status))
    // 'Likely Real' is the real backend verdict; Verified/Misleading are legacy.
    && ['Likely Real', 'Likely False', 'Unverified', 'Verified', 'Misleading'].includes(String(v.verdict))
    && (v.confidence === null || finite(v.confidence)) && text(v.explanation)
    && stringList(v.phrases) && Array.isArray(v.sources)
    && v.sources.every(s => record(s) && text(s.title) && text(s.note) && text(s.url) && /^https?:\/\//i.test(s.url))
    && record(v.signals)
    && (v.report == null || validReport(v.report))
    && (v.inputKind == null || ['text', 'url', 'file'].includes(String(v.inputKind)))
    && (v.modelPredictions == null || Array.isArray(v.modelPredictions) && v.modelPredictions.every(m => record(m) && text(m.name) && text(m.status) && (m.prediction == null || text(m.prediction))))
    && (v.transformerPredictions == null || Array.isArray(v.transformerPredictions) && v.transformerPredictions.every(m => record(m) && text(m.name) && text(m.kind) && (m.probability == null || finite(m.probability)) && (m.prediction == null || text(m.prediction)) && (m.reason == null || text(m.reason))))
    && (v.agentTrace == null || Array.isArray(v.agentTrace) && v.agentTrace.every(m => record(m) && text(m.agent) && text(m.status)))
    && (v.modelMargin == null || finite(v.modelMargin))
    && (v.modelTerms == null || Array.isArray(v.modelTerms) && v.modelTerms.every(m => record(m) && text(m.term) && finite(m.weight)))
    && (v.attachment == null || record(v.attachment) && text(v.attachment.name));
}
/** Fill legacy signal fields a cached record may lack (0 = not measured). */
function normalizeAnalysis(item: Analysis): Analysis {
  const s = item.signals as Partial<Analysis['signals']> | undefined;
  return {
    ...item,
    signals: {
      source: finite(s?.source) ? s.source : 0,
      factdb: finite(s?.factdb) ? s.factdb : 0,
      linguistic: finite(s?.linguistic) ? s.linguistic : 0,
      clickbait: finite(s?.clickbait) ? s.clickbait : 0,
    },
  };
}
const unique = (items: Analysis[]) => Array.from(new Map(items.map(item => [item.id, item])).values());
function validMessage(v: unknown): v is Message {
  return record(v) && safeId(v.id) && safeId(v.conversationId) && text(v.text) && finite(v.ts)
    && (v.role === 'user' || v.role === 'assistant') && (v.resultId == null || safeId(v.resultId));
}

/**
 * Merge backend history summaries with the local cache. A cached full report
 * (with .report) wins over its summary; local demo/legacy records are kept;
 * cached full reports beyond the backend list limit stay available offline.
 * Backend failure (offline, wrong URL, ...) never blocks login — there is no
 * auth, so no 401 handling — the local cache is used and a warning logged.
 */
export async function loadHistory(email: string) {
  await pending;
  const storage = await getStorage();
  const [rawHistory, rawChat, rawDraft] = await Promise.all([
    storage.getItem(historyKey(email)), storage.getItem(chatKey(email)), storage.getItem(draftStorageKey(email)),
  ]);
  const history = parseObject(rawHistory), savedChat = parseObject(rawChat), drafts = parseObject(rawDraft);
  let items = unique((Array.isArray(history.items) ? history.items.filter(validAnalysis) : []).map(normalizeAnalysis));
  try {
    const remote = unique((await fetchReports(email)).filter(validAnalysis).map(normalizeAnalysis));
    const localById = new Map(items.map(i => [i.id, i]));
    const remoteIds = new Set(remote.map(i => i.id));
    items = [
      ...remote.map(summary => {
        const cached = localById.get(summary.id);
        return cached?.report ? cached : summary;
      }),
      ...items.filter(i => !remoteIds.has(i.id)),
    ].sort((a, b) => b.ts - a.ts);
  } catch {
    console.warn('Backend history unavailable; using local cache. Check the backend URL in Settings.');
  }
  const ids = new Set(items.map(i => i.id));
  const localBookmarkIds = Array.isArray(history.bookmarkIds) ? history.bookmarkIds.filter((id): id is string => safeId(id) && ids.has(id)) : [];
  // Server bookmarks (signed-in account) merge with local ones; offline or
  // signed-out simply keeps the local set. Local bookmarks are also pushed
  // up once here so a report saved offline reaches the account.
  let serverBookmarkIds: string[] = [];
  try {
    serverBookmarkIds = (await fetchServerBookmarks()).map(b => b.verificationId).filter(id => safeId(id));
    const serverSet = new Set(serverBookmarkIds);
    for (const id of localBookmarkIds) {
      if (!serverSet.has(id)) syncBookmark(id, true).catch(() => {
        console.warn('Bookmark sync pending (offline or local-only report); kept on this device.');
      });
    }
  } catch {
    console.warn('Server bookmarks unavailable; using bookmarks saved on this device.');
  }
  const bookmarkIds = [...new Set([...localBookmarkIds, ...serverBookmarkIds])];
  const messages = (Array.isArray(savedChat.messages) ? savedChat.messages.filter(validMessage) : [])
    .map(m => ({ ...m, conversationId: ids.has(m.conversationId) ? m.conversationId : m.resultId && ids.has(m.resultId) ? m.resultId : 'general' }));
  const feedback: ReturnType<typeof store.getState>['chat']['feedback'] = {};
  if (record(savedChat.feedback)) for (const [id, value] of Object.entries(savedChat.feedback)) {
    if (safeId(id) && record(value) && typeof value.helpful === 'boolean' && text(value.comment)) {
      feedback[id] = { helpful: value.helpful, comment: value.comment.slice(0, 500) };
    }
  }
  const chatDrafts: Record<string, string> = {};
  if (record(drafts.chatDrafts)) for (const key of [draftKey('general'), ...items.map(i => draftKey(i.id))]) {
    const value = drafts.chatDrafts[key];
    if (text(value) && value) chatDrafts[key] = value.slice(0, appConfig.limits.chat);
  }
  store.dispatch(restoreHistory({
    items, bookmarkIds,
    draft: text(drafts.scannerDraft) ? drafts.scannerDraft.slice(0, appConfig.limits.claim) : '',
    category: choose(drafts.scannerCategory, appConfig.categories, 'All'),
    filter: choose<HistoryFilter>(drafts.historyFilter, HISTORY_FILTERS, 'All'),
  }));
  store.dispatch(restoreChat({ messages, feedback, drafts: chatDrafts }));
}

export function startPersistence() {
  let prev = store.getState();
  return store.subscribe(() => {
    const next = store.getState(), old = prev;
    prev = next;
    if (!next.auth.hydrated) return;
    const s = next.settings, o = old.settings;
    const { theme, language, notifications, city, autoVerify, notificationPrefs, weights, homeCategory, backendUrl, chatLanguage, defaultRadiusKm, translationMode, followedReportIds } = s;
    if (!old.auth.hydrated || theme !== o.theme || language !== o.language || notifications !== o.notifications || city !== o.city
      || autoVerify !== o.autoVerify || notificationPrefs !== o.notificationPrefs || weights !== o.weights
      || homeCategory !== o.homeCategory || backendUrl !== o.backendUrl
      || chatLanguage !== o.chatLanguage || defaultRadiusKm !== o.defaultRadiusKm
      || translationMode !== o.translationMode || followedReportIds !== o.followedReportIds) {
      enqueue(PREF, { theme, language, notifications, city, autoVerify, notificationPrefs, weights, homeCategory, backendUrl, chatLanguage, defaultRadiusKm, translationMode, followedReportIds });
    }
    // Keep the HTTP client's base URL in sync if only the store was updated
    // (Settings should call setApiBaseUrl itself for validation feedback).
    if (backendUrl !== o.backendUrl && backendUrl !== getApiBaseUrl()) {
      setApiBaseUrl(backendUrl).catch(() => {
        console.warn('Stored backend URL is invalid; keeping the previous address.');
      });
    }
    const email = next.auth.user?.email;
    if (!email || !next.auth.isLoggedIn) return;
    // Best-effort account sync: preferences to PATCH /auth/me/preferences.
    if (theme !== o.theme || notifications !== o.notifications
      || defaultRadiusKm !== o.defaultRadiusKm || language !== o.language
      || notificationPrefs !== o.notificationPrefs || chatLanguage !== o.chatLanguage
      || translationMode !== o.translationMode) {
      syncPreferences({
        theme, notificationsEnabled: notifications, nearbyRadiusKm: defaultRadiusKm,
        settings: { language, notificationPrefs, chatLanguage, translationMode },
      }).catch(() => {
        console.warn('Preferences sync pending (offline); kept on this device.');
      });
    }
    // Bookmark toggles to POST/DELETE /bookmarks/{id}. Local state is the
    // offline source; a failed sync never removes the local bookmark.
    if (next.history.bookmarkIds !== old.history.bookmarkIds) {
      const before = new Set(old.history.bookmarkIds);
      const after = new Set(next.history.bookmarkIds);
      for (const id of after) if (!before.has(id)) {
        syncBookmark(id, true).catch(() => {
          console.warn('Bookmark sync pending (offline or local-only report); kept on this device.');
        });
      }
      for (const id of before) if (!after.has(id)) {
        syncBookmark(id, false).catch(() => {
          console.warn('Bookmark removal sync pending (offline); will reconcile on next login.');
        });
      }
    }
    const newSession = email !== old.auth.user?.email || !old.auth.hydrated || !old.auth.isLoggedIn;
    const h = next.history, c = next.chat;
    if (newSession || h.items !== old.history.items || h.bookmarkIds !== old.history.bookmarkIds) {
      enqueue(historyKey(email), { items: h.items, bookmarkIds: h.bookmarkIds });
    }
    if (newSession || c.messages !== old.chat.messages || c.feedback !== old.chat.feedback) {
      enqueue(chatKey(email), { messages: c.messages, feedback: c.feedback });
    }
    if (newSession || h.draft !== old.history.draft || h.category !== old.history.category || h.filter !== old.history.filter || c.drafts !== old.chat.drafts) {
      enqueue(draftStorageKey(email), { scannerDraft: h.draft, scannerCategory: h.category, historyFilter: h.filter, chatDrafts: c.drafts });
    }
  });
}
