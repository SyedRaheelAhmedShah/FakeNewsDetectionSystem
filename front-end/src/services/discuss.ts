/**
 * Discuss v2 pure logic: backend-response mapping, radius/distance helpers,
 * comment sorting/validation, and the on-device report-summary answers used
 * until the backend chat endpoint exists.
 *
 * Honesty rules enforced here:
 * - No fabricated comments, users, or AI answers. Local answers are composed
 *   only from the saved verification report and labelled 'report-summary'.
 * - Distances are approximate buckets ("~3 km away"); exact coordinates of
 *   other people never reach the UI.
 */
import type { Analysis, EvidenceUI } from '../types';
import { RADIUS_OPTIONS_KM } from '../types/discuss';
import type {
  CitationUI, CommentSort, DiscussComment, DiscussLanguage, NearbySummary,
  RadiusKm, TranslationResult,
} from '../types/discuss';
import { isApiError } from './api';

export const COMMENT_MAX_CHARS = 1000;
export const CHAT_MAX_CHARS = 2000;

export const SUGGESTED_QUESTIONS = [
  'Why this verdict?',
  'Show the evidence',
  'Which sources disagree?',
  'Explain simply',
  'What is still unverified?',
] as const;

/* ------------------------------ radius helpers ----------------------------- */

export function isRadiusKm(value: unknown): value is RadiusKm {
  return typeof value === 'number' && (RADIUS_OPTIONS_KM as readonly number[]).includes(value);
}

/** Snap any stored/slider value to the nearest supported radius chip. */
export function snapRadiusKm(value: number): RadiusKm {
  if (!Number.isFinite(value)) return 10;
  let best: RadiusKm = 10;
  let bestDiff = Infinity;
  for (const option of RADIUS_OPTIONS_KM) {
    const diff = Math.abs(option - value);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = option;
    }
  }
  return best;
}

/** Slider is 0–100; map it onto the discrete radius chips (log-ish feel). */
export function radiusFromSlider(value: number): RadiusKm {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 50));
  const index = Math.round((clamped / 100) * (RADIUS_OPTIONS_KM.length - 1));
  return RADIUS_OPTIONS_KM[index];
}

export function sliderFromRadius(radius: RadiusKm): number {
  const index = RADIUS_OPTIONS_KM.indexOf(radius);
  return Math.round((index / (RADIUS_OPTIONS_KM.length - 1)) * 100);
}

/**
 * Approximate distance label. Deliberately coarse: under 1 km is "<1 km",
 * otherwise whole kilometres — never metres, never exact position.
 */
export function formatDistance(distanceKm: number | null | undefined): string | null {
  if (distanceKm == null || !Number.isFinite(distanceKm) || distanceKm < 0) return null;
  if (distanceKm < 1) return '<1 km away';
  return `~${Math.round(distanceKm)} km away`;
}

/** Round coordinates to ~1 km precision before they leave the device. */
export function coarsenCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

/* ----------------------------- comment helpers ----------------------------- */

export function validateCommentText(text: string): string | null {
  const clean = (text ?? '').trim();
  if (!clean) return 'Write a comment first.';
  if (clean.length > COMMENT_MAX_CHARS) {
    return `Comments are limited to ${COMMENT_MAX_CHARS.toLocaleString()} characters.`;
  }
  return null;
}

export function sortComments(comments: DiscussComment[], sort: CommentSort): DiscussComment[] {
  const byNewest = (a: DiscussComment, b: DiscussComment) =>
    Date.parse(b.createdAt) - Date.parse(a.createdAt);
  const sorted = [...comments].sort(
    sort === 'most_liked'
      ? (a, b) => b.likeCount - a.likeCount || byNewest(a, b)
      : byNewest,
  );
  return sorted.map(c => ({ ...c, replies: sortComments(c.replies, sort) }));
}

export function countComments(comments: DiscussComment[]): number {
  return comments.reduce((n, c) => n + 1 + countComments(c.replies), 0);
}

/** True when the backend simply has not implemented Discuss yet (404/501). */
export function isBackendPendingError(error: unknown): boolean {
  return isApiError(error) && (error.status === 404 || error.status === 501);
}

/* --------------------------- response mapping ------------------------------ */

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v : null;
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

const LANGUAGES: readonly string[] = ['auto', 'en', 'ur', 'ur-Latn', 'es', 'ar', 'hi', 'fr', 'de'];
function asLanguage(v: unknown, fallback: DiscussLanguage = 'en'): DiscussLanguage {
  return typeof v === 'string' && LANGUAGES.includes(v) ? (v as DiscussLanguage) : fallback;
}

export function mapCitation(raw: unknown): CitationUI | null {
  if (!record(raw)) return null;
  const url = str(raw.url);
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const relation = str(raw.relation)?.toUpperCase();
  return {
    title: str(raw.title) ?? url,
    url,
    publisher: str(raw.publisher),
    relation:
      relation === 'SUPPORTS' || relation === 'CONTRADICTS' || relation === 'NEUTRAL'
        ? relation
        : null,
  };
}

export interface DiscussChatReply {
  answer: string;
  language: DiscussLanguage;
  detectedLanguage: DiscussLanguage | null;
  citations: CitationUI[];
  messageId: string | null;
}

export function mapChatReply(raw: unknown): DiscussChatReply {
  if (!record(raw) || !str(raw.answer)) {
    throw new Error('Backend returned an invalid chat reply.');
  }
  return {
    answer: str(raw.answer) as string,
    language: asLanguage(raw.language),
    detectedLanguage: raw.detected_language ? asLanguage(raw.detected_language) : null,
    citations: Array.isArray(raw.citations)
      ? raw.citations.map(mapCitation).filter((c): c is CitationUI => c !== null)
      : [],
    messageId: str(raw.message_id),
  };
}

export function mapComment(raw: unknown): DiscussComment | null {
  if (!record(raw)) return null;
  const id = str(raw.id);
  const text = str(raw.text);
  if (!id || !text) return null;
  const status = str(raw.status);
  return {
    id,
    reportId: str(raw.report_id) ?? '',
    parentId: str(raw.parent_id),
    authorName: str(raw.author_name) ?? 'VeriCheck user',
    isOwn: raw.is_own === true,
    text,
    language: asLanguage(raw.language),
    createdAt: str(raw.created_at) ?? new Date(0).toISOString(),
    distanceKm: num(raw.distance_km),
    areaLabel: str(raw.area_label),
    likeCount: Math.max(0, Math.round(num(raw.like_count) ?? 0)),
    likedByMe: raw.liked_by_me === true,
    replyCount: Math.max(0, Math.round(num(raw.reply_count) ?? 0)),
    replies: Array.isArray(raw.replies)
      ? raw.replies.map(mapComment).filter((c): c is DiscussComment => c !== null)
      : [],
    citesSource: raw.cites_source === true,
    status: status === 'flagged' || status === 'removed' ? status : 'visible',
  };
}

export function mapComments(raw: unknown): DiscussComment[] {
  const list = record(raw) && Array.isArray(raw.comments) ? raw.comments : raw;
  if (!Array.isArray(list)) throw new Error('Backend returned invalid comments.');
  return list.map(mapComment).filter((c): c is DiscussComment => c !== null);
}

export function mapNearbySummary(raw: unknown, reportId: string, radiusKm: number): NearbySummary {
  if (!record(raw)) throw new Error('Backend returned an invalid nearby summary.');
  return {
    reportId: str(raw.report_id) ?? reportId,
    radiusKm: num(raw.radius_km) ?? radiusKm,
    commentCount: Math.max(0, Math.round(num(raw.comment_count) ?? 0)),
    participantCount: Math.max(0, Math.round(num(raw.participant_count) ?? 0)),
    latestActivityAt: str(raw.latest_activity_at),
  };
}

export function mapTranslation(raw: unknown): TranslationResult {
  if (!record(raw) || !str(raw.translated_text)) {
    throw new Error('Backend returned an invalid translation.');
  }
  return {
    translatedText: str(raw.translated_text) as string,
    sourceLanguage: asLanguage(raw.source_language, 'auto'),
    targetLanguage: asLanguage(raw.target_language),
    provider: str(raw.provider) ?? 'backend',
  };
}

/* --------------------- on-device report-summary answers -------------------- */

function evidenceLines(evidence: EvidenceUI[], relation: EvidenceUI['relation']): string[] {
  return evidence
    .filter(e => e.relation === relation)
    .slice(0, 4)
    .map(e => `• ${e.publisher ?? e.domain ?? 'Source'}: ${e.title}`);
}

function citationsFrom(evidence: EvidenceUI[]): CitationUI[] {
  return evidence.slice(0, 6).map(e => ({
    title: e.title,
    url: e.url,
    publisher: e.publisher,
    relation: e.relation,
  }));
}

/**
 * Compose an answer ONLY from the saved report. Used when the backend chat
 * endpoint is not implemented yet; the UI labels these "Report summary —
 * not live AI". Returns null when there is no report to summarise.
 */
export function localReportAnswer(
  analysis: Analysis | undefined,
  question: string,
): { text: string; citations: CitationUI[] } | null {
  if (!analysis) return null;
  const report = analysis.report;
  const q = question.toLowerCase();
  const evidence = report?.evidence ?? [];
  const supports = evidenceLines(evidence, 'SUPPORTS');
  const contradicts = evidenceLines(evidence, 'CONTRADICTS');
  const neutral = evidenceLines(evidence, 'NEUTRAL');

  if (/evidence|source|proof|saboot|ثبوت/.test(q) && !/disagree|against|contradict/.test(q)) {
    const lines = [
      supports.length ? `Supporting:\n${supports.join('\n')}` : '',
      contradicts.length ? `Contradicting:\n${contradicts.join('\n')}` : '',
      neutral.length ? `Neutral / context:\n${neutral.join('\n')}` : '',
    ].filter(Boolean);
    return {
      text: lines.length
        ? lines.join('\n\n')
        : 'No evidence was retrieved for this report, which is why it could not be verified from sources.',
      citations: citationsFrom(evidence),
    };
  }
  if (/disagree|against|contradict|opposite|mukhalif/.test(q)) {
    return {
      text: contradicts.length
        ? `These sources contradict the claim:\n${contradicts.join('\n')}`
        : 'No retrieved source directly contradicts this claim. That alone does not prove it true — the verdict still depends on supporting evidence.',
      citations: citationsFrom(evidence.filter(e => e.relation === 'CONTRADICTS')),
    };
  }
  if (/unverified|missing|unknown|still|baqi/.test(q)) {
    return {
      text:
        analysis.verdict === 'Unverified'
          ? `This claim is Unverified: ${analysis.explanation} More independent, primary-source evidence would be needed to move it to Likely Real or Likely False.`
          : `The verdict is ${analysis.verdict}. Remaining uncertainty: evidence can change as new reporting appears, and the ML model score is only a writing-style signal, not proof.`,
      citations: citationsFrom(evidence),
    };
  }
  if (/simple|easy|explain|samjhao|آسان/.test(q)) {
    return {
      text: `In simple words: the claim was checked against ${evidence.length} retrieved source${evidence.length === 1 ? '' : 's'}. ${analysis.explanation}`,
      citations: citationsFrom(evidence),
    };
  }
  // Default / "why this verdict?"
  return {
    text: `Verdict: ${analysis.verdict}. ${analysis.explanation}${
      report?.model?.predictedLabel
        ? `\n\nThe ML model read the writing style as ${report.model.predictedLabel}, but reliable evidence outweighs that signal in the final verdict.`
        : ''
    }`,
    citations: citationsFrom(evidence),
  };
}
