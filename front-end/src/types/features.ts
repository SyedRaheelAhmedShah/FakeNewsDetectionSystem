/**
 * Feature types for the frontend-first contract in
 * docs/frontend_backend_contract.md (voice interface, claim timeline,
 * source profiles, followed topics/alerts, community voting/reputation,
 * misinformation heatmap, PDF export).
 *
 * Honesty rules:
 * - Every field maps 1:1 from a documented backend response (snake_case on
 *   the wire, camelCase here) or is computed on-device from the user's own
 *   saved reports by a clearly-labelled local helper in
 *   services/featuresApi.ts. Nothing here fabricates counts, scores, or
 *   people: unknown numbers are `null`, never invented.
 * - Community signals (votes, reputation, comments) are opinion, never
 *   verification. They must always be presented subordinate to the
 *   evidence-based verdict and must never feed back into it.
 * - Image/video verification and reverse image search are deliberately
 *   out of scope (removed at the project owner's request). Existing
 *   text/URL/file (document) verification is unchanged.
 */
import type { CoarseLocation, DiscussLanguage } from './discuss';

export type { CoarseLocation, DiscussLanguage };

/** Interim anonymous identity, same convention as Discuss (see contract). */
export interface FeatureIdentity {
  displayName?: string;
}

/* ---------------------------------- voice --------------------------------- */

/** Languages the voice interface is designed for (subset of Discuss). */
export type VoiceLanguage = 'en' | 'ur' | 'es';

export type VoiceAvailability = 'available' | 'not-installed';

export interface VoiceAvailabilityReport {
  speechToText: VoiceAvailability;
  textToSpeech: VoiceAvailability;
  /** Human-readable, honest explanation shown in the UI. */
  note: string;
}

/* -------------------------------- timeline -------------------------------- */

export type TimelineEventKind =
  | 'claim'
  | 'evidence'
  | 'factcheck'
  | 'verdict'
  | 'update';

export interface TimelineEvent {
  id: string;
  /** ISO-8601 timestamp of the event. */
  at: string;
  title: string;
  detail: string;
  kind: TimelineEventKind;
  url: string | null;
  publisher: string | null;
}

/* ------------------------------ source profile ----------------------------- */

export interface SourceHistoryPoint {
  /** ISO-8601 timestamp. */
  at: string;
  /** Credibility score in [0, 1] at that time. */
  score: number;
}

export interface SourceRecentReport {
  reportId: string;
  title: string;
  verdictLabel: string;
  /** ISO-8601 timestamp. */
  at: string;
}

export interface SourceProfile {
  /** Normalised registrable domain, e.g. "example.com" (no "www."). */
  domain: string;
  publisher: string | null;
  /** Mean credibility in [0, 1], or null when there is no data. */
  credibilityScore: number | null;
  /** Backend category label, e.g. "high" | "medium" | "low" | "unknown". */
  credibilityCategory: string;
  summary: string;
  /** Distinct reports in which this source appeared as evidence. */
  totalReports: number;
  supportsCount: number;
  contradictsCount: number;
  neutralCount: number;
  history: SourceHistoryPoint[];
  recentReports: SourceRecentReport[];
  /**
   * 'backend' = aggregate across the backend's reports.
   * 'local-history' = computed on-device from this device's saved reports
   * only (works today, offline) — the UI must label it as local.
   */
  origin: 'backend' | 'local-history';
}

/* ----------------------------- topics & alerts ----------------------------- */

export type TopicKind = 'topic' | 'area';

export interface Topic {
  id: string;
  label: string;
  kind: TopicKind;
  /** Null when unknown (e.g. the built-in default list) — never invented. */
  followers: number | null;
  /** Whether the current device follows it, when known. */
  followed?: boolean;
}

export type AlertKind =
  | 'topic'
  | 'area'
  | 'report-update'
  | 'community'
  | 'system';

export interface AlertItem {
  id: string;
  title: string;
  body: string;
  /** ISO-8601 timestamp. */
  at: string;
  reportId: string | null;
  read: boolean;
  kind: AlertKind;
}

export interface FollowTopicResult {
  id: string;
  following: boolean;
  followers: number | null;
}

/* --------------------------- voting & reputation --------------------------- */

export type VoteChoice = 'real' | 'fake' | 'unsure';

export interface VoteCounts {
  real: number;
  fake: number;
  unsure: number;
}

export interface CommunityVote extends VoteCounts {
  myVote: VoteChoice | null;
  total: number;
}

export interface VotePercentages extends VoteCounts {
  total: number;
}

export interface Reputation {
  level: number;
  title: string;
  points: number;
  /** Points needed to reach the next level, or null at the top level. */
  nextLevelPoints: number | null;
  badges: string[];
}

/** Pure level thresholds derived from points alone (no badges). */
export interface ReputationLevel {
  level: number;
  title: string;
  points: number;
  nextLevelPoints: number | null;
}

/* --------------------------------- heatmap --------------------------------- */

export interface HeatZone {
  id: string;
  areaLabel: string;
  /** Approximate distance from the requested coarse location, whole km. */
  distanceKm: number;
  claimCount: number;
  likelyFalseCount: number;
  unverifiedCount: number;
  /** Normalised intensity in [0, 1] for colour scaling. */
  intensity: number;
}

/* -------------------------------- PDF export ------------------------------- */

export interface ReportPdf {
  /** Backend-generated PDF URL; the client only opens/shares it. */
  url: string;
  /** ISO-8601 expiry of the URL, or null if it does not expire. */
  expiresAt: string | null;
}
