/**
 * Discuss v2 types — the frontend-first contract the backend will implement
 * next phase (see docs/discuss_backend_contract.md). Nothing here fabricates
 * data: every field maps 1:1 from a documented backend response, and the UI
 * shows an explicit "backend update pending" state until those endpoints
 * exist.
 */
import type { EvidenceRelation } from './index';

/** Chat/comment language. 'auto' = detect from the user's text. */
export type DiscussLanguage =
  | 'auto'
  | 'en'
  | 'ur'
  | 'ur-Latn' // Roman Urdu
  | 'es'
  | 'ar'
  | 'hi'
  | 'fr'
  | 'de';

export interface LanguageOption {
  code: DiscussLanguage;
  label: string;
  nativeLabel: string;
  rtl: boolean;
}

export const DISCUSS_LANGUAGES: readonly LanguageOption[] = [
  { code: 'auto', label: 'Auto-detect', nativeLabel: 'Auto', rtl: false },
  { code: 'en', label: 'English', nativeLabel: 'English', rtl: false },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', rtl: true },
  { code: 'ur-Latn', label: 'Roman Urdu', nativeLabel: 'Roman Urdu', rtl: false },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', rtl: false },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', rtl: false },
  { code: 'fr', label: 'French', nativeLabel: 'Français', rtl: false },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', rtl: false },
] as const;

export const RADIUS_OPTIONS_KM = [1, 5, 10, 25, 50] as const;
export type RadiusKm = (typeof RADIUS_OPTIONS_KM)[number];

export type CommentSort = 'newest' | 'most_liked';

export interface CitationUI {
  title: string;
  url: string;
  publisher: string | null;
  relation: EvidenceRelation | null;
}

export interface DiscussChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  ts: number;
  language: DiscussLanguage;
  citations: CitationUI[];
  /**
   * 'backend' = live answer from POST /discuss/{id}/chat.
   * 'report-summary' = composed on-device from the saved verification
   * report only (clearly labelled in UI, never presented as live AI).
   */
  source: 'backend' | 'report-summary';
  helpful?: boolean | null;
}

export interface DiscussComment {
  id: string;
  reportId: string;
  parentId: string | null;
  authorName: string;
  /** True when the backend says this comment belongs to the current user. */
  isOwn: boolean;
  text: string;
  language: DiscussLanguage;
  createdAt: string;
  /** Rounded by the server; the UI only ever shows "~3 km away". */
  distanceKm: number | null;
  areaLabel: string | null;
  likeCount: number;
  likedByMe: boolean;
  replyCount: number;
  replies: DiscussComment[];
  /** Comment cites at least one source the backend could verify exists. */
  citesSource: boolean;
  /** Moderation state from the backend; hidden comments are not returned. */
  status: 'visible' | 'flagged' | 'removed';
}

export interface NearbySummary {
  reportId: string;
  radiusKm: number;
  commentCount: number;
  participantCount: number;
  latestActivityAt: string | null;
}

export interface CoarseLocation {
  /** Rounded to ~1 km precision before leaving the device. */
  lat: number;
  lng: number;
  areaLabel: string;
  source: 'manual-area' | 'device';
}

export interface TranslationResult {
  translatedText: string;
  sourceLanguage: DiscussLanguage;
  targetLanguage: DiscussLanguage;
  provider: string;
}
