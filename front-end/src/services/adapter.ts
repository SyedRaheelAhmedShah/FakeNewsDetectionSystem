/**
 * Pure mapping from FastAPI JSON (see backend docs/api_contract.md and
 * schemas.py) to the app's UI types. No React Native / axios imports, so this
 * is unit-testable in plain Jest.
 *
 * Honesty rules enforced here:
 * - Null stays null. A missing probability/confidence is never replaced with
 *   an invented number; screens must render "unavailable" for null.
 * - ML model output (writing-style signal) is kept separate from the
 *   evidence-based verdict. Analysis.confidence is the ML confidence as a
 *   percentage, NOT factual certainty.
 * - Analysis.score (legacy 0-100 gauge field) is the backend decision-score
 *   strength: round(100 * max(support_score, contradict_score)), or 0 when
 *   the backend reported no decision scores. It is not a probability that
 *   the claim is true; prefer report.supportScore/contradictScore in UI.
 * - Legacy signals are derived only from real fields: source = mean evidence
 *   credibility %, factdb = % of evidence from a fact_check provider,
 *   linguistic = ML confidence % (0 when unavailable), clickbait = 0 because
 *   the backend does not measure it (0 means "not measured", not "none").
 *   New UI should read report.* instead of these legacy fields.
 */
import type {
  Analysis, BackendVerdict, ClaimUI, EvidenceUI, HeadlineUI, HealthUI,
  ModelAnalysisUI, Verdict, VerifyReportUI,
} from '../types';

/** Thrown when a backend payload does not match the documented shape.
 *  backend.ts wraps this as ApiError kind 'validation'. */
export class AdapterValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdapterValidationError';
  }
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const strOr = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Probability-like field: finite number in [0,1], otherwise null (never invented). */
const prob = (v: unknown): number | null => (finite(v) && v >= 0 && v <= 1 ? v : null);
/** Non-nullable score field (schema default 0.0): absent/invalid -> 0. */
const scoreOr0 = (v: unknown): number => (finite(v) ? v : 0);
const stringList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const bool = (v: unknown): boolean => v === true;

export const VERDICT_LABELS: Record<BackendVerdict, Verdict> = {
  LIKELY_REAL: 'Likely Real',
  LIKELY_FALSE: 'Likely False',
  UNVERIFIED: 'Unverified',
};

export function isBackendVerdict(v: unknown): v is BackendVerdict {
  return v === 'LIKELY_REAL' || v === 'LIKELY_FALSE' || v === 'UNVERIFIED';
}

export function mapModelAnalysis(raw: unknown): ModelAnalysisUI {
  const m: Rec = rec(raw) ? raw : {};
  const label = m.predicted_label;
  return {
    status: m.status === 'available' ? 'available' : 'unavailable',
    predictedLabel: label === 'REAL' || label === 'FAKE' ? label : null,
    realProbability: prob(m.real_probability),
    fakeProbability: prob(m.fake_probability),
    confidence: prob(m.confidence),
    modelName: str(m.model_name),
    modelVersion: str(m.model_version),
    latencyMs: finite(m.latency_ms) ? m.latency_ms : null,
    detail: str(m.detail),
    basis: strOr(m.basis, 'full_text'),
  };
}

export function mapEvidenceItem(raw: unknown): EvidenceUI | null {
  if (!rec(raw)) return null;
  const title = str(raw.title);
  const url = str(raw.url);
  if (!title || !url) return null;
  const relation = raw.relation;
  return {
    title,
    publisher: str(raw.publisher),
    url,
    publishedAt: str(raw.published_at),
    snippet: strOr(raw.snippet, ''),
    evidenceText: strOr(raw.evidence_text, ''),
    relation: relation === 'SUPPORTS' || relation === 'CONTRADICTS' ? relation : 'NEUTRAL',
    relationConfidence: prob(raw.relation_confidence),
    relationMethod: strOr(raw.relation_method, 'heuristic'),
    credibility: scoreOr0(raw.credibility),
    credibilityCategory: strOr(raw.credibility_category, 'unknown'),
    credibilityReasons: stringList(raw.credibility_reasons),
    relevance: scoreOr0(raw.relevance),
    claimIndex: finite(raw.claim_index) ? raw.claim_index : null,
    domain: str(raw.domain),
    provider: strOr(raw.provider, ''),
    sourceType: strOr(raw.source_type, 'web_search'),
    headlineOnly: bool(raw.headline_only),
    factCheckRating: str(raw.fact_check_rating),
    isPrimarySource: bool(raw.is_primary_source),
    isSyndicatedCopy: bool(raw.is_syndicated_copy),
  };
}

export function mapClaim(raw: unknown): ClaimUI | null {
  if (!rec(raw)) return null;
  const text = str(raw.text);
  if (!text) return null;
  return {
    text,
    claimType: strOr(raw.claim_type, 'verifiable'),
    verifiable: raw.verifiable !== false,
    entities: stringList(raw.entities),
    dates: stringList(raw.dates),
    numbers: stringList(raw.numbers),
    keywords: stringList(raw.keywords),
    method: strOr(raw.method, ''),
  };
}

/** Map a VerifyResponse. Throws AdapterValidationError on a malformed payload
 *  rather than letting the UI show a guessed verdict. */
export function mapVerifyReport(raw: unknown): VerifyReportUI {
  if (!rec(raw)) throw new AdapterValidationError('Backend returned an invalid verification report.');
  const verificationId = str(raw.verification_id);
  if (!verificationId) throw new AdapterValidationError('Backend report is missing its verification id.');
  if (!isBackendVerdict(raw.verdict)) {
    throw new AdapterValidationError('Backend report has an unknown verdict value.');
  }
  const verdict = raw.verdict;
  const decision: Rec = rec(raw.decision_scores) ? raw.decision_scores : {};
  const timings: Rec = rec(raw.timings) ? raw.timings : {};
  const original: Rec = rec(raw.original_prediction) ? raw.original_prediction : {};
  const dlRaw = original.distilbert ?? original.dl;
  return {
    verificationId,
    inputText: strOr(raw.input_text, ''),
    claims: (Array.isArray(raw.extracted_claims) ? raw.extracted_claims : [])
      .map(mapClaim).filter((c): c is ClaimUI => c !== null),
    model: mapModelAnalysis(raw.model_analysis),
    dlModel: rec(dlRaw) ? mapModelAnalysis(dlRaw) : null,
    evidence: (Array.isArray(raw.evidence) ? raw.evidence : [])
      .map(mapEvidenceItem).filter((e): e is EvidenceUI => e !== null),
    verdict,
    verdictLabel: str(raw.verdict_label) ?? VERDICT_LABELS[verdict],
    explanation: strOr(raw.explanation, ''),
    sources: stringList(raw.sources),
    searchStatus: strOr(raw.search_status, 'not_run'),
    supportScore: prob(decision.support_score),
    contradictScore: prob(decision.contradict_score),
    strongThreshold: prob(decision.strong_threshold),
    supportingDomains: stringList(decision.supporting_domains),
    contradictingDomains: stringList(decision.contradicting_domains),
    totalMs: finite(timings.total_ms) ? timings.total_ms : null,
    createdAt: strOr(raw.created_at, ''),
    extraction: rec(raw.extraction) ? raw.extraction : null,
  };
}

/** Build the legacy Analysis record screens/history use, from a real report.
 *  See the file header for exactly how score/confidence/signals are derived. */
export function analysisFromReport(
  report: VerifyReportUI,
  category?: string,
  attachment?: { name: string; type?: string; size: number },
  inputKind?: 'text' | 'url' | 'file',
): Analysis {
  const decisionStrength = Math.max(report.supportScore ?? 0, report.contradictScore ?? 0);
  const hasDecision = report.supportScore !== null || report.contradictScore !== null;
  const evidence = report.evidence;
  const avgCredibility = evidence.length
    ? evidence.reduce((sum, e) => sum + e.credibility, 0) / evidence.length
    : 0;
  const factCheckShare = evidence.length
    ? evidence.filter(e => e.sourceType === 'fact_check').length / evidence.length
    : 0;
  const parsedTs = Date.parse(report.createdAt);
  const labelOf = (m: ModelAnalysisUI): 'Real' | 'Fake' | null =>
    m.predictedLabel === 'REAL' ? 'Real' : m.predictedLabel === 'FAKE' ? 'Fake' : null;
  const modelPredictions: NonNullable<Analysis['modelPredictions']> = [
    { name: report.model.modelName ?? 'Traditional model', prediction: labelOf(report.model), status: report.model.status },
  ];
  if (report.dlModel) {
    modelPredictions.push({
      name: report.dlModel.modelName ?? 'Deep-learning model',
      prediction: labelOf(report.dlModel),
      status: report.dlModel.status,
    });
  }
  return {
    id: report.verificationId,
    text: report.inputText,
    score: hasDecision ? Math.round(decisionStrength * 100) : 0,
    verdict: VERDICT_LABELS[report.verdict],
    signals: {
      source: Math.round(avgCredibility * 100),
      factdb: Math.round(factCheckShare * 100),
      linguistic: report.model.confidence !== null ? Math.round(report.model.confidence * 100) : 0,
      clickbait: 0, // not measured by the backend
    },
    phrases: [],
    sources: evidence.map(e => ({
      title: e.title,
      url: e.url,
      note: [e.relation, e.publisher ?? e.domain, e.factCheckRating ? `Fact-check rating: ${e.factCheckRating}` : null]
        .filter(Boolean).join(' · '),
    })),
    ts: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
    status: report.verdict === 'UNVERIFIED' ? 'insufficient-evidence' : 'verified',
    explanation: report.explanation,
    confidence: report.model.confidence !== null ? Math.round(report.model.confidence * 100) : null,
    modelPrediction: labelOf(report.model),
    modelPredictions,
    transformerPredictions: report.dlModel
      ? [{
          name: report.dlModel.modelName ?? 'Deep-learning model',
          kind: 'binary' as const,
          prediction: report.dlModel.predictedLabel,
          probability: report.dlModel.confidence !== null ? report.dlModel.confidence * 100 : null,
          status: report.dlModel.status,
          reason: report.dlModel.detail ?? undefined,
        }]
      : undefined,
    category,
    attachment,
    report,
    inputKind,
  };
}

export function mapHeadlines(raw: unknown): HeadlineUI[] {
  const results = rec(raw) && Array.isArray(raw.results) ? raw.results : Array.isArray(raw) ? raw : null;
  if (!results) throw new AdapterValidationError('Backend returned invalid headlines.');
  const headlines: HeadlineUI[] = [];
  for (const item of results) {
    if (!rec(item)) continue;
    const title = str(item.title);
    const url = str(item.url);
    if (!title || !url) continue;
    headlines.push({
      title,
      url,
      publisher: str(item.publisher),
      publishedAt: str(item.published_at),
    });
  }
  return headlines;
}

export function mapHealth(raw: unknown): HealthUI {
  if (!rec(raw)) throw new AdapterValidationError('Backend returned an invalid health response.');
  const providers: Record<string, boolean> = {};
  if (rec(raw.providers)) {
    for (const [key, value] of Object.entries(raw.providers)) {
      if (typeof value === 'boolean') providers[key] = value;
    }
  }
  return {
    status: strOr(raw.status, 'unknown'),
    modelAvailable: bool(raw.model_available),
    searchConfigured: bool(raw.search_configured),
    providers,
    raw,
  };
}

export interface HistorySummaryUI {
  verificationId: string;
  inputTextPreview: string;
  verdict: BackendVerdict;
  verdictLabel: string;
  createdAt: string;
}

export function mapHistorySummaries(raw: unknown): HistorySummaryUI[] {
  const items = rec(raw) && Array.isArray(raw.items) ? raw.items : Array.isArray(raw) ? raw : null;
  if (!items) throw new AdapterValidationError('Backend returned invalid history.');
  const summaries: HistorySummaryUI[] = [];
  for (const item of items) {
    if (!rec(item)) continue;
    const verificationId = str(item.verification_id);
    if (!verificationId || !isBackendVerdict(item.verdict)) continue;
    summaries.push({
      verificationId,
      inputTextPreview: strOr(item.input_text_preview, ''),
      verdict: item.verdict,
      verdictLabel: str(item.verdict_label) ?? VERDICT_LABELS[item.verdict],
      createdAt: strOr(item.created_at, ''),
    });
  }
  return summaries;
}

/**
 * A history summary has no evidence/model detail, so the Analysis built from
 * it has report === undefined, confidence === null, and score 0. Screens
 * should lazily fetch the full report (fetchFullReport in reportDatabase.ts)
 * when the user opens such an item, then upsertScan() the result.
 */
export function analysisFromHistorySummary(summary: HistorySummaryUI): Analysis {
  const parsedTs = Date.parse(summary.createdAt);
  return {
    id: summary.verificationId,
    text: summary.inputTextPreview,
    score: 0,
    verdict: VERDICT_LABELS[summary.verdict],
    signals: { source: 0, factdb: 0, linguistic: 0, clickbait: 0 },
    phrases: [],
    sources: [],
    ts: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
    status: summary.verdict === 'UNVERIFIED' ? 'insufficient-evidence' : 'verified',
    explanation: 'Summary from backend history. Open this report to load its evidence and explanation.',
    confidence: null,
  };
}

export interface ModelsUI {
  activeModel: { status: string; modelName: string | null; modelVersion: string | null; detail: string | null };
  dlModel: { status: string; modelName: string | null; detail: string | null };
  plannedModels: { name: string; status: string }[];
  note: string | null;
  raw: Rec;
}

export function mapModels(raw: unknown): ModelsUI {
  if (!rec(raw)) throw new AdapterValidationError('Backend returned invalid model information.');
  const active: Rec = rec(raw.active_model) ? raw.active_model : {};
  const dl: Rec = rec(raw.dl_model) ? raw.dl_model : rec(raw.distilbert_model) ? raw.distilbert_model : {};
  const planned = Array.isArray(raw.planned_models) ? raw.planned_models : [];
  return {
    activeModel: {
      status: strOr(active.status, 'unavailable'),
      modelName: str(active.model_name),
      modelVersion: str(active.model_version),
      detail: str(active.detail),
    },
    dlModel: {
      status: strOr(dl.status, 'unavailable'),
      modelName: str(dl.model_name),
      detail: str(dl.detail),
    },
    plannedModels: planned
      .filter(rec)
      .map(m => ({ name: strOr(m.name, ''), status: strOr(m.status, 'not_loaded') }))
      .filter(m => m.name !== ''),
    note: str(raw.note),
    raw,
  };
}

export interface SearchResultUI {
  title: string;
  url: string;
  snippet: string;
  publisher: string | null;
  publishedAt: string | null;
  provider: string;
  sourceType: string;
  headlineOnly: boolean;
  factCheckRating: string | null;
}

export interface SearchOutcomeUI {
  status: string; // ok | unavailable | error
  provider: string | null;
  providersUsed: string[];
  providersFailed: string[];
  cached: boolean;
  detail: string | null;
  results: SearchResultUI[];
}

export function mapSearchOutcome(raw: unknown): SearchOutcomeUI {
  if (!rec(raw)) throw new AdapterValidationError('Backend returned an invalid search response.');
  const results: SearchResultUI[] = [];
  for (const item of Array.isArray(raw.results) ? raw.results : []) {
    if (!rec(item)) continue;
    const title = str(item.title);
    const url = str(item.url);
    if (!title || !url) continue;
    results.push({
      title,
      url,
      snippet: strOr(item.snippet, ''),
      publisher: str(item.publisher),
      publishedAt: str(item.published_at),
      provider: strOr(item.provider, ''),
      sourceType: strOr(item.source_type, 'web_search'),
      headlineOnly: bool(item.headline_only),
      factCheckRating: str(item.fact_check_rating),
    });
  }
  return {
    status: strOr(raw.status, 'error'),
    provider: str(raw.provider),
    providersUsed: stringList(raw.providers_used),
    providersFailed: stringList(raw.providers_failed),
    cached: bool(raw.cached),
    detail: str(raw.detail),
    results,
  };
}

export function mapClaimsResponse(raw: unknown): { claims: ClaimUI[]; method: string } {
  if (!rec(raw) || !Array.isArray(raw.claims)) {
    throw new AdapterValidationError('Backend returned invalid claim extraction.');
  }
  return {
    claims: raw.claims.map(mapClaim).filter((c): c is ClaimUI => c !== null),
    method: strOr(raw.method, ''),
  };
}

export interface ExtractionUI {
  text: string;
  raw: Rec;
}

export function mapExtraction(raw: unknown): ExtractionUI {
  if (!rec(raw) || typeof raw.text !== 'string') {
    throw new AdapterValidationError('Backend returned invalid extraction output.');
  }
  return { text: raw.text, raw };
}
