/**
 * Typed client + pure helpers for the feature contract in
 * docs/frontend_backend_contract.md: claim timeline, source profiles,
 * followed topics/alerts, community voting/reputation, misinformation
 * heatmap, and PDF export. (Voice lives in services/voice.ts.
 * Image/video verification and reverse image search are out of scope.)
 *
 * Honesty rules, same as Discuss:
 * - The backend implements these endpoints next phase. Until then calls
 *   fail with ApiError; HTTP 404/501 means "backend update pending"
 *   (isBackendPendingError) and the UI shows that state — never fake data.
 * - Response mappers validate shape: malformed payloads throw instead of
 *   reaching the UI as guessed numbers. Unknown counts stay null.
 * - Local helpers (timelineFromAnalysis, sourceProfileFromAnalyses,
 *   buildTextReport, DEFAULT_TOPICS) work today, offline, using ONLY the
 *   user's own saved reports, and are labelled as local in the UI.
 * - Community votes/reputation are opinion, subordinate to the
 *   evidence-based verdict; they never influence it.
 * - No API keys are sent from the app. Identity is the same interim
 *   anonymous per-device id as Discuss (same storage key, so it is the
 *   same device identity across features).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Analysis, EvidenceUI } from '../types';
import type { CoarseLocation } from '../types/discuss';
import type {
  AlertItem, AlertKind, CommunityVote, FeatureIdentity, FollowTopicResult,
  HeatZone, ReportPdf, Reputation, ReputationLevel, SourceProfile,
  TimelineEvent, TimelineEventKind, Topic, VoteChoice, VoteCounts,
  VotePercentages,
} from '../types/features';
import { apiGet, apiPost, ApiError, RequestOptions } from './api';
import { coarsenCoordinate, isBackendPendingError } from './discuss';

export { isBackendPendingError };
export type { RequestOptions };

/* ------------------------------- identity -------------------------------- */

// Same key as discussApi.ts on purpose: one anonymous device identity.
const DEVICE_ID_KEY = '@vericheck/discuss-device-id/v1';
let cachedDeviceId: string | null = null;

async function deviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const saved = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (saved) {
      cachedDeviceId = saved;
      return saved;
    }
  } catch { /* fall through to generating one */ }
  const generated = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  cachedDeviceId = generated;
  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
  } catch { /* in-memory id still works for this session */ }
  return generated;
}

async function identityHeaders(
  identity?: FeatureIdentity,
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-VeriCheck-Device-Id': await deviceId(),
  };
  const name = identity?.displayName?.replace(/[\r\n]/g, ' ').trim().slice(0, 60);
  if (name) headers['X-VeriCheck-Display-Name'] = name;
  return headers;
}

const enc = encodeURIComponent;
const TIMEOUTS = { read: 20000, write: 20000, pdf: 60000 } as const;

/* --------------------------- mapping primitives --------------------------- */

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v : null;
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
/** Non-negative integer count; absent/invalid -> 0. */
const count = (v: unknown): number => Math.max(0, Math.round(num(v) ?? 0));
/** Count that stays null when the backend did not report it. */
const countOrNull = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.max(0, Math.round(n));
};
/** Probability-like score in [0, 1]; anything else -> null (never invented). */
const probOrNull = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n >= 0 && n <= 1 ? n : null;
};
const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
const httpUrl = (v: unknown): string | null => {
  const s = str(v);
  return s && /^https?:\/\/[^\s]+$/i.test(s) ? s : null;
};
/** ISO timestamp string, or null when absent/unparseable. */
const isoOrNull = (v: unknown): string | null => {
  const s = str(v);
  return s && Number.isFinite(Date.parse(s)) ? s : null;
};

/** Run a mapper, surfacing shape problems as ApiError kind 'validation'. */
function mapped<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(
      'validation',
      e instanceof Error ? e.message : 'Backend returned an invalid response.',
    );
  }
}

function requireId(value: string, label: string): string {
  const clean = (value ?? '').trim();
  if (!clean) throw new ApiError('validation', `Missing ${label}.`);
  return clean;
}

/* -------------------------------- timeline -------------------------------- */

const TIMELINE_KINDS: readonly string[] = [
  'claim', 'evidence', 'factcheck', 'verdict', 'update',
];

export function mapTimelineEvent(raw: unknown): TimelineEvent | null {
  if (!record(raw)) return null;
  const at = isoOrNull(raw.at ?? raw.created_at);
  const title = str(raw.title);
  if (!at || !title) return null;
  const kind = str(raw.kind);
  return {
    id: str(raw.id) ?? `${at}-${title}`,
    at,
    title,
    detail: str(raw.detail) ?? '',
    kind: kind && TIMELINE_KINDS.includes(kind)
      ? (kind as TimelineEventKind)
      : 'update',
    url: httpUrl(raw.url),
    publisher: str(raw.publisher),
  };
}

export function mapTimeline(raw: unknown): TimelineEvent[] {
  const list = record(raw) && Array.isArray(raw.events) ? raw.events : raw;
  if (!Array.isArray(list)) {
    throw new Error('Backend returned an invalid claim timeline.');
  }
  return list
    .map(mapTimelineEvent)
    .filter((e): e is TimelineEvent => e !== null)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** GET /discuss/{report_id}/timeline — full server-side claim timeline. */
export async function getClaimTimeline(
  reportId: string,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<TimelineEvent[]> {
  const data = await apiGet<unknown>(
    `/discuss/${enc(requireId(reportId, 'report id'))}/timeline`,
    { timeoutMs: TIMEOUTS.read, headers: await identityHeaders(identity), ...opts },
  );
  return mapped(() => mapTimeline(data));
}

const RELATION_LABEL: Record<EvidenceUI['relation'], string> = {
  SUPPORTS: 'Supports the claim',
  CONTRADICTS: 'Contradicts the claim',
  NEUTRAL: 'Neutral / context',
};

/**
 * Build a timeline ONLY from the saved report on this device: dated
 * evidence items plus the verdict date. Works now, offline. Evidence
 * without a publication date is omitted rather than given an invented
 * date; there is no "claim first seen" event because the device does not
 * know when the claim first circulated.
 */
export function timelineFromAnalysis(
  analysis: Analysis | null | undefined,
): TimelineEvent[] {
  if (!analysis) return [];
  const report = analysis.report;
  const events: TimelineEvent[] = [];
  const seen = new Set<string>();

  (report?.evidence ?? []).forEach((item, index) => {
    const at = isoOrNull(item.publishedAt);
    if (!at) return;
    const key = `${at}|${item.url}`;
    if (seen.has(key)) return;
    seen.add(key);
    const isFactCheck = Boolean(item.factCheckRating)
      || /fact.?check/i.test(item.sourceType);
    const detailParts = [RELATION_LABEL[item.relation]];
    if (item.factCheckRating) {
      detailParts.push(`Fact-check rating: ${item.factCheckRating}`);
    }
    if (item.headlineOnly) detailParts.push('Headline only');
    events.push({
      id: `local-evidence-${index}-${item.url}`,
      at,
      title: item.title,
      detail: detailParts.join(' · '),
      kind: isFactCheck ? 'factcheck' : 'evidence',
      url: httpUrl(item.url),
      publisher: item.publisher ?? item.domain,
    });
  });

  const verdictAt = isoOrNull(report?.createdAt)
    ?? (Number.isFinite(analysis.ts) && analysis.ts > 0
      ? new Date(analysis.ts).toISOString()
      : null);
  if (verdictAt) {
    events.push({
      id: `local-verdict-${analysis.id}`,
      at: verdictAt,
      title: `Verdict: ${report?.verdictLabel ?? analysis.verdict}`,
      detail: report?.explanation ?? analysis.explanation ?? '',
      kind: 'verdict',
      url: null,
      publisher: null,
    });
  }

  // Chronological; the verdict sorts after same-timestamp evidence.
  return events.sort((a, b) => {
    const diff = Date.parse(a.at) - Date.parse(b.at);
    if (diff !== 0) return diff;
    return (a.kind === 'verdict' ? 1 : 0) - (b.kind === 'verdict' ? 1 : 0);
  });
}

/* ------------------------------ source profile ----------------------------- */

/** "https://www.Example.com:443/a?b" -> "example.com"; invalid -> "". */
export function normalizeDomain(input: string): string {
  const clean = (input ?? '').trim().toLowerCase();
  if (!clean) return '';
  const host = clean
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .split(/[/?#]/)[0]
    .split('@').pop() as string;
  const domain = host.split(':')[0].replace(/^www\./, '').replace(/\.$/, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? domain : '';
}

function evidenceDomain(item: EvidenceUI): string {
  return normalizeDomain(item.domain ?? '')
    || normalizeDomain(item.url);
}

export function mapSourceProfile(raw: unknown, domain?: string): SourceProfile {
  if (!record(raw)) throw new Error('Backend returned an invalid source profile.');
  const resolvedDomain = normalizeDomain(str(raw.domain) ?? '')
    || normalizeDomain(domain ?? '');
  if (!resolvedDomain) {
    throw new Error('Backend returned a source profile without a domain.');
  }
  const history = Array.isArray(raw.history)
    ? raw.history
      .filter(record)
      .map(point => ({ at: isoOrNull(point.at), score: probOrNull(point.score) }))
      .filter((p): p is { at: string; score: number } => p.at !== null && p.score !== null)
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    : [];
  const recentReports = Array.isArray(raw.recent_reports)
    ? raw.recent_reports
      .filter(record)
      .map(item => ({
        reportId: str(item.report_id) ?? '',
        title: str(item.title) ?? '',
        verdictLabel: str(item.verdict_label) ?? 'Unverified',
        at: isoOrNull(item.at) ?? '',
      }))
      .filter(item => item.reportId && item.at)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    : [];
  return {
    domain: resolvedDomain,
    publisher: str(raw.publisher),
    credibilityScore: probOrNull(raw.credibility_score),
    credibilityCategory: str(raw.credibility_category) ?? 'unknown',
    summary: str(raw.summary) ?? '',
    totalReports: count(raw.total_reports),
    supportsCount: count(raw.supports_count),
    contradictsCount: count(raw.contradicts_count),
    neutralCount: count(raw.neutral_count),
    history,
    recentReports,
    origin: 'backend',
  };
}

/** GET /sources/{domain} — backend-wide aggregate for one publisher domain. */
export async function getSourceProfile(
  domain: string,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<SourceProfile> {
  const clean = normalizeDomain(domain);
  if (!clean) throw new ApiError('validation', 'Enter a valid source domain.');
  const data = await apiGet<unknown>(`/sources/${enc(clean)}`, {
    timeoutMs: TIMEOUTS.read,
    headers: await identityHeaders(identity),
    ...opts,
  });
  return mapped(() => mapSourceProfile(data, clean));
}

/** Legacy local credibility may be 0–1 or 0–100; normalise, else null. */
function localCredibility(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  if (value >= 0 && value <= 1) return value;
  if (value > 1 && value <= 100) return value / 100;
  return null;
}

function mostFrequent(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: string | null = null;
  let bestCount = 0;
  for (const [value, n] of counts) {
    if (n > bestCount) {
      best = value;
      bestCount = n;
    }
  }
  return best;
}

/**
 * Aggregate a source profile ONLY from evidence in this device's saved
 * reports. Works now, offline. `origin: 'local-history'` and the summary
 * say so plainly — this is not a global publisher rating.
 */
export function sourceProfileFromAnalyses(
  domain: string,
  analyses: readonly Analysis[],
): SourceProfile {
  const clean = normalizeDomain(domain);
  let supports = 0;
  let contradicts = 0;
  let neutral = 0;
  const publishers: string[] = [];
  const categories: string[] = [];
  const credibilityValues: number[] = [];
  const history: SourceProfile['history'] = [];
  const recentReports: SourceProfile['recentReports'] = [];
  let totalReports = 0;

  for (const analysis of analyses ?? []) {
    const report = analysis.report;
    const matching = (report?.evidence ?? []).filter(
      item => clean && evidenceDomain(item) === clean,
    );
    if (!matching.length) continue;
    totalReports += 1;
    const reportCredibility: number[] = [];
    for (const item of matching) {
      if (item.relation === 'SUPPORTS') supports += 1;
      else if (item.relation === 'CONTRADICTS') contradicts += 1;
      else neutral += 1;
      if (item.publisher) publishers.push(item.publisher);
      if (item.credibilityCategory && item.credibilityCategory !== 'unknown') {
        categories.push(item.credibilityCategory);
      }
      const credibility = localCredibility(item.credibility);
      if (credibility !== null) {
        credibilityValues.push(credibility);
        reportCredibility.push(credibility);
      }
    }
    const at = isoOrNull(report?.createdAt)
      ?? (analysis.ts > 0 ? new Date(analysis.ts).toISOString() : null);
    if (at && reportCredibility.length) {
      history.push({
        at,
        score: reportCredibility.reduce((a, b) => a + b, 0) / reportCredibility.length,
      });
    }
    if (at) {
      const title = (report?.inputText ?? analysis.text ?? '').trim();
      recentReports.push({
        reportId: report?.verificationId ?? analysis.id,
        title: title.length > 120 ? `${title.slice(0, 117)}…` : title,
        verdictLabel: report?.verdictLabel ?? analysis.verdict,
        at,
      });
    }
  }

  history.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  recentReports.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return {
    domain: clean,
    publisher: mostFrequent(publishers),
    credibilityScore: credibilityValues.length
      ? credibilityValues.reduce((a, b) => a + b, 0) / credibilityValues.length
      : null,
    credibilityCategory: mostFrequent(categories) ?? 'unknown',
    summary: totalReports
      ? `Local history only: based on ${totalReports} report${totalReports === 1 ? '' : 's'} saved on this device where ${clean} appeared as evidence. This is not a global publisher rating.`
      : `No reports saved on this device cite ${clean || 'this source'} yet.`,
    totalReports,
    supportsCount: supports,
    contradictsCount: contradicts,
    neutralCount: neutral,
    history,
    recentReports: recentReports.slice(0, 10),
    origin: 'local-history',
  };
}

/* ----------------------------- topics & alerts ----------------------------- */

/**
 * Built-in topic list shown until GET /topics exists (and as the offline
 * fallback). Follower counts are null — unknown, never invented.
 */
export const DEFAULT_TOPICS: readonly Topic[] = [
  { id: 'politics', label: 'Politics', kind: 'topic', followers: null, followed: false },
  { id: 'health', label: 'Health', kind: 'topic', followers: null, followed: false },
  { id: 'scams', label: 'Scams & Fraud', kind: 'topic', followers: null, followed: false },
  { id: 'sports', label: 'Sports', kind: 'topic', followers: null, followed: false },
  { id: 'weather', label: 'Weather', kind: 'topic', followers: null, followed: false },
  { id: 'education', label: 'Education', kind: 'topic', followers: null, followed: false },
  { id: 'technology', label: 'Technology', kind: 'topic', followers: null, followed: false },
  { id: 'local-rawalpindi', label: 'Local: Rawalpindi', kind: 'area', followers: null, followed: false },
  { id: 'local-islamabad', label: 'Local: Islamabad', kind: 'area', followers: null, followed: false },
] as const;

export function mapTopic(raw: unknown): Topic | null {
  if (!record(raw)) return null;
  const id = str(raw.id);
  const label = str(raw.label) ?? str(raw.name);
  if (!id || !label) return null;
  return {
    id,
    label,
    kind: raw.kind === 'area' ? 'area' : 'topic',
    followers: countOrNull(raw.followers ?? raw.follower_count),
    followed: typeof raw.followed === 'boolean'
      ? raw.followed
      : typeof raw.following === 'boolean'
        ? raw.following
        : undefined,
  };
}

export function mapTopics(raw: unknown): Topic[] {
  const list = record(raw) && Array.isArray(raw.topics) ? raw.topics : raw;
  if (!Array.isArray(list)) throw new Error('Backend returned invalid topics.');
  return list.map(mapTopic).filter((t): t is Topic => t !== null);
}

/**
 * Overlay locally-stored follow choices onto a topic list (backend or
 * DEFAULT_TOPICS). Accepts a Set/array of followed ids or an id->boolean
 * record, whichever the screen persists.
 */
export function mergeFollowState(
  topics: readonly Topic[],
  followed: Iterable<string> | Record<string, boolean>,
): Topic[] {
  const followedIds = new Set<string>();
  if (followed && typeof followed === 'object' && Symbol.iterator in followed) {
    for (const id of followed as Iterable<string>) followedIds.add(id);
  } else if (record(followed)) {
    for (const [id, value] of Object.entries(followed)) {
      if (value) followedIds.add(id);
    }
  }
  return topics.map(topic => ({ ...topic, followed: followedIds.has(topic.id) }));
}

/** GET /topics — followable topics/areas with follower counts. */
export async function getTopics(
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<Topic[]> {
  const data = await apiGet<unknown>('/topics', {
    timeoutMs: TIMEOUTS.read,
    headers: await identityHeaders(identity),
    ...opts,
  });
  return mapped(() => mapTopics(data));
}

/** POST /topics/{id}/follow — idempotent follow/unfollow. */
export async function followTopic(
  topicId: string,
  follow: boolean,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<FollowTopicResult> {
  const id = requireId(topicId, 'topic id');
  const data = await apiPost<unknown>(
    `/topics/${enc(id)}/follow`,
    { following: follow },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
  return mapped(() => {
    if (!record(data)) throw new Error('Backend returned an invalid follow result.');
    const topic = mapTopic(data);
    return {
      id: topic?.id ?? str(data.id) ?? id,
      following: typeof data.following === 'boolean'
        ? data.following
        : typeof data.followed === 'boolean'
          ? data.followed
          : follow,
      followers: topic?.followers ?? countOrNull(data.followers ?? data.follower_count),
    };
  });
}

const ALERT_KINDS: readonly string[] = [
  'topic', 'area', 'report-update', 'community', 'system',
];

export function mapAlert(raw: unknown): AlertItem | null {
  if (!record(raw)) return null;
  const id = str(raw.id);
  const title = str(raw.title);
  const at = isoOrNull(raw.at ?? raw.created_at);
  if (!id || !title || !at) return null;
  const kind = str(raw.kind);
  return {
    id,
    title,
    body: str(raw.body) ?? '',
    at,
    reportId: str(raw.report_id),
    read: raw.read === true,
    kind: kind && ALERT_KINDS.includes(kind) ? (kind as AlertKind) : 'system',
  };
}

export function mapAlerts(raw: unknown): AlertItem[] {
  const list = record(raw) && Array.isArray(raw.alerts) ? raw.alerts : raw;
  if (!Array.isArray(list)) throw new Error('Backend returned invalid alerts.');
  return list
    .map(mapAlert)
    .filter((a): a is AlertItem => a !== null)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** GET /alerts — alerts for followed topics/areas and report updates. */
export async function getAlerts(
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<AlertItem[]> {
  const data = await apiGet<unknown>('/alerts', {
    timeoutMs: TIMEOUTS.read,
    headers: await identityHeaders(identity),
    ...opts,
  });
  return mapped(() => mapAlerts(data));
}

/** POST /alerts/{id}/read — mark one alert read (idempotent). */
export async function markAlertRead(
  alertId: string,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<void> {
  await apiPost<unknown>(
    `/alerts/${enc(requireId(alertId, 'alert id'))}/read`,
    {},
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
}

/* --------------------------- voting & reputation --------------------------- */

const VOTE_CHOICES: readonly string[] = ['real', 'fake', 'unsure'];

export function isVoteChoice(value: unknown): value is VoteChoice {
  return typeof value === 'string' && VOTE_CHOICES.includes(value);
}

export function mapCommunityVote(raw: unknown): CommunityVote {
  if (!record(raw)) throw new Error('Backend returned an invalid community vote.');
  const counts: VoteCounts = {
    real: count(raw.real),
    fake: count(raw.fake),
    unsure: count(raw.unsure),
  };
  return {
    ...counts,
    myVote: isVoteChoice(raw.my_vote) ? raw.my_vote : null,
    // Derived from the counts so the total can never disagree with them.
    total: counts.real + counts.fake + counts.unsure,
  };
}

/**
 * GET /discuss/{report_id}/vote. Community opinion only — the UI must
 * keep this visually subordinate to the evidence-based verdict.
 */
export async function getCommunityVote(
  reportId: string,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<CommunityVote> {
  const data = await apiGet<unknown>(
    `/discuss/${enc(requireId(reportId, 'report id'))}/vote`,
    { timeoutMs: TIMEOUTS.read, headers: await identityHeaders(identity), ...opts },
  );
  return mapped(() => mapCommunityVote(data));
}

/** POST /discuss/{report_id}/vote — cast/change my vote; returns totals. */
export async function castVote(
  reportId: string,
  vote: VoteChoice,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<CommunityVote> {
  if (!isVoteChoice(vote)) {
    throw new ApiError('validation', 'Choose Real, Fake, or Unsure.');
  }
  const data = await apiPost<unknown>(
    `/discuss/${enc(requireId(reportId, 'report id'))}/vote`,
    { vote },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
  return mapped(() => mapCommunityVote(data));
}

/**
 * Whole-number percentages that sum to exactly 100 (largest-remainder),
 * or all zeros when nobody has voted.
 */
export function votePercentages(counts: VoteCounts): VotePercentages {
  const clean: VoteCounts = {
    real: count(counts?.real),
    fake: count(counts?.fake),
    unsure: count(counts?.unsure),
  };
  const total = clean.real + clean.fake + clean.unsure;
  if (total === 0) return { real: 0, fake: 0, unsure: 0, total: 0 };
  const keys: VoteChoice[] = ['real', 'fake', 'unsure'];
  const exact = keys.map(key => (clean[key] / total) * 100);
  const result: VotePercentages = {
    real: Math.floor(exact[0]),
    fake: Math.floor(exact[1]),
    unsure: Math.floor(exact[2]),
    total,
  };
  let remainder = 100 - (result.real + result.fake + result.unsure);
  const byFraction = keys
    .map((key, i) => ({ key, fraction: exact[i] - Math.floor(exact[i]) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { key } of byFraction) {
    if (remainder <= 0) break;
    result[key] += 1;
    remainder -= 1;
  }
  return result;
}

/** Level thresholds (points required). Backend awards points; see contract. */
export const REPUTATION_THRESHOLDS: readonly { level: number; title: string; minPoints: number }[] = [
  { level: 1, title: 'Newcomer', minPoints: 0 },
  { level: 2, title: 'Contributor', minPoints: 50 },
  { level: 3, title: 'Trusted Contributor', minPoints: 150 },
  { level: 4, title: 'Community Helper', minPoints: 400 },
  { level: 5, title: 'Fact-check Champion', minPoints: 1000 },
] as const;

/** Pure points -> level/title/next-threshold mapping. */
export function reputationLevel(points: number): ReputationLevel {
  const clean = count(points);
  let current = REPUTATION_THRESHOLDS[0];
  for (const threshold of REPUTATION_THRESHOLDS) {
    if (clean >= threshold.minPoints) current = threshold;
  }
  const next = REPUTATION_THRESHOLDS.find(t => t.level === current.level + 1);
  return {
    level: current.level,
    title: current.title,
    points: clean,
    nextLevelPoints: next ? next.minPoints : null,
  };
}

export function mapReputation(raw: unknown): Reputation {
  if (!record(raw)) throw new Error('Backend returned an invalid reputation.');
  const points = count(raw.points);
  const derived = reputationLevel(points);
  return {
    // Prefer the backend's level/title when present; fall back to the
    // documented thresholds so older payloads still render honestly.
    level: count(raw.level) || derived.level,
    title: str(raw.title) ?? derived.title,
    points,
    nextLevelPoints: raw.next_level_points === null
      ? null
      : countOrNull(raw.next_level_points) ?? derived.nextLevelPoints,
    badges: Array.isArray(raw.badges)
      ? raw.badges.filter((b): b is string => typeof b === 'string' && b.trim() !== '')
      : [],
  };
}

/** GET /me/reputation — my points/level/badges for this device identity. */
export async function getMyReputation(
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<Reputation> {
  const data = await apiGet<unknown>('/me/reputation', {
    timeoutMs: TIMEOUTS.read,
    headers: await identityHeaders(identity),
    ...opts,
  });
  return mapped(() => mapReputation(data));
}

/* --------------------------------- heatmap --------------------------------- */

/** Linear intensity in [0, 1] for a zone count relative to the busiest zone. */
export function zoneIntensity(claimCount: number, maxClaimCount: number): number {
  const value = num(claimCount);
  const max = num(maxClaimCount);
  if (value === null || max === null || max <= 0 || value <= 0) return 0;
  return clamp01(value / max);
}

/**
 * Heat colour for an intensity in [0, 1]: transparent at 0, deepening
 * red as intensity rises. Pair with a text label — colour alone must
 * never be the only signal.
 */
export function heatColorIntensity(intensity: number): string {
  const value = clamp01(intensity);
  if (value <= 0) return 'rgba(220, 38, 38, 0)';
  const alpha = 0.15 + 0.75 * value;
  return `rgba(220, 38, 38, ${alpha.toFixed(2)})`;
}

/** Alias for heatColorIntensity. */
export const heatColor = heatColorIntensity;

export function mapHeatZone(raw: unknown, maxClaimCount?: number): HeatZone | null {
  if (!record(raw)) return null;
  const areaLabel = str(raw.area_label) ?? str(raw.areaLabel);
  if (!areaLabel) return null;
  const claimCount = count(raw.claim_count);
  const reportedIntensity = probOrNull(raw.intensity);
  return {
    id: str(raw.id) ?? areaLabel,
    areaLabel,
    distanceKm: Math.max(0, Math.round(num(raw.distance_km) ?? 0)),
    claimCount,
    likelyFalseCount: count(raw.likely_false_count),
    unverifiedCount: count(raw.unverified_count),
    intensity: reportedIntensity
      ?? zoneIntensity(claimCount, maxClaimCount ?? claimCount),
  };
}

export function mapHeatZones(raw: unknown): HeatZone[] {
  const list = record(raw) && Array.isArray(raw.zones) ? raw.zones : raw;
  if (!Array.isArray(list)) throw new Error('Backend returned an invalid heatmap.');
  const maxClaimCount = list.reduce(
    (max, item) => (record(item) ? Math.max(max, count(item.claim_count)) : max),
    0,
  );
  return list
    .map(item => mapHeatZone(item, maxClaimCount))
    .filter((z): z is HeatZone => z !== null)
    .sort((a, b) => b.intensity - a.intensity || a.distanceKm - b.distanceKm);
}

/**
 * GET /heatmap?radius_km&lat&lng — aggregated claim counts by coarse
 * area. Coordinates are re-coarsened to ~1 km before leaving the device;
 * the response contains area labels and counts only, never people.
 */
export async function getHeatmap(
  radiusKm: number,
  location: CoarseLocation,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<HeatZone[]> {
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
    throw new ApiError('validation', 'Choose a heatmap radius first.');
  }
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
    throw new ApiError('validation', 'Choose an area first so the heatmap can be centred.');
  }
  const data = await apiGet<unknown>('/heatmap', {
    timeoutMs: TIMEOUTS.read,
    headers: await identityHeaders(identity),
    params: {
      radius_km: Math.min(Math.max(Math.round(radiusKm), 1), 100),
      lat: coarsenCoordinate(location.lat),
      lng: coarsenCoordinate(location.lng),
    },
    ...opts,
  });
  return mapped(() => mapHeatZones(data));
}

/* -------------------------------- PDF export ------------------------------- */

export function mapReportPdf(raw: unknown): ReportPdf {
  if (!record(raw)) throw new Error('Backend returned an invalid PDF link.');
  const url = httpUrl(raw.url);
  if (!url) throw new Error('Backend returned an invalid PDF link.');
  return { url, expiresAt: isoOrNull(raw.expires_at) };
}

/**
 * GET /report/{report_id}/pdf — backend-generated PDF. The client only
 * opens/shares the returned URL; it never renders a fake PDF locally.
 * Until this exists, buildTextReport() below is the export that works.
 */
export async function requestReportPdf(
  reportId: string,
  identity?: FeatureIdentity,
  opts?: RequestOptions,
): Promise<ReportPdf> {
  const data = await apiGet<unknown>(
    `/report/${enc(requireId(reportId, 'report id'))}/pdf`,
    { timeoutMs: TIMEOUTS.pdf, headers: await identityHeaders(identity), ...opts },
  );
  return mapped(() => mapReportPdf(data));
}

/**
 * Plain-text export of a saved report, generated on-device from the
 * report itself (works now, offline, shareable via the share sheet).
 * Contains only what the report contains — no invented fields.
 */
export function buildTextReport(analysis: Analysis): string {
  const report = analysis.report;
  const verdictLabel = report?.verdictLabel ?? analysis.verdict;
  const claim = (report?.inputText ?? analysis.text ?? '').trim();
  const explanation = (report?.explanation ?? analysis.explanation ?? '').trim();
  const dateIso = isoOrNull(report?.createdAt)
    ?? (analysis.ts > 0 ? new Date(analysis.ts).toISOString() : null);
  const evidence = report?.evidence ?? [];

  const lines: string[] = [
    'VeriCheck AI — Verification Report',
    '==================================',
    '',
    `Verdict: ${verdictLabel}`,
  ];
  if (dateIso) lines.push(`Checked: ${dateIso}`);
  lines.push('', 'Claim:', claim || '(no claim text saved)');
  if (explanation) lines.push('', 'Why:', explanation);

  lines.push('', `Evidence (${evidence.length}):`);
  if (!evidence.length) {
    lines.push('No evidence was retrieved for this report.');
  } else {
    evidence.forEach((item, index) => {
      const publisher = item.publisher ?? item.domain ?? 'Unknown publisher';
      const published = isoOrNull(item.publishedAt);
      lines.push(
        `${index + 1}. [${item.relation}] ${item.title}`,
        `   ${publisher}${published ? ` · ${published}` : ''}`,
        `   ${item.url}`,
      );
      if (item.factCheckRating) {
        lines.push(`   Fact-check rating: ${item.factCheckRating}`);
      }
    });
  }

  const model = report?.model;
  if (model?.predictedLabel) {
    lines.push(
      '',
      `ML writing-style signal: ${model.predictedLabel}`
        + `${model.modelName ? ` (${model.modelName})` : ''}. `
        + 'This reflects writing style only, not factual proof; '
        + 'retrieved evidence outweighs it in the verdict.',
    );
  }

  lines.push(
    '',
    'Note: "Unverified" means evidence was insufficient or conflicting — '
      + 'it does not mean the claim is false. Verdicts can change as new '
      + 'reporting appears.',
    'Exported on-device from the saved VeriCheck report.',
  );
  return lines.join('\n');
}
