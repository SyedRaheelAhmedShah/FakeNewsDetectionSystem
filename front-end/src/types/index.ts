/** UI verdicts. 'Likely Real'/'Likely False'/'Unverified' are the real backend
 * verdicts; 'Verified'/'Misleading' remain only for legacy local records. */
export type Verdict = 'Likely Real' | 'Likely False' | 'Unverified' | 'Verified' | 'Misleading';
export type BackendVerdict = 'LIKELY_REAL' | 'LIKELY_FALSE' | 'UNVERIFIED';
export type EvidenceRelation = 'SUPPORTS' | 'CONTRADICTS' | 'NEUTRAL';

export interface ModelAnalysisUI {
  status: 'available' | 'unavailable';
  predictedLabel: 'REAL' | 'FAKE' | null;
  realProbability: number | null;
  fakeProbability: number | null;
  /** Writing-style model confidence only — never factual certainty. */
  confidence: number | null;
  modelName: string | null;
  modelVersion: string | null;
  latencyMs: number | null;
  detail: string | null;
  basis: string;
}

export interface EvidenceUI {
  title: string;
  publisher: string | null;
  url: string;
  publishedAt: string | null;
  snippet: string;
  evidenceText: string;
  relation: EvidenceRelation;
  relationConfidence: number | null;
  relationMethod: string;
  credibility: number;
  credibilityCategory: string;
  credibilityReasons: string[];
  relevance: number;
  claimIndex: number | null;
  domain: string | null;
  provider: string;
  sourceType: string;
  headlineOnly: boolean;
  factCheckRating: string | null;
  isPrimarySource: boolean;
  isSyndicatedCopy: boolean;
}

export interface ClaimUI {
  text: string;
  claimType: string;
  verifiable: boolean;
  entities: string[];
  dates: string[];
  numbers: string[];
  keywords: string[];
  method: string;
}

/** Typed UI model mapped from the real FastAPI VerifyResponse. */
export interface VerifyReportUI {
  verificationId: string;
  inputText: string;
  claims: ClaimUI[];
  model: ModelAnalysisUI;
  dlModel: ModelAnalysisUI | null;
  evidence: EvidenceUI[];
  verdict: BackendVerdict;
  verdictLabel: string;
  explanation: string;
  sources: string[];
  searchStatus: string;
  supportScore: number | null;
  contradictScore: number | null;
  strongThreshold: number | null;
  supportingDomains: string[];
  contradictingDomains: string[];
  totalMs: number | null;
  createdAt: string;
  extraction: Record<string, unknown> | null;
}

export interface HeadlineUI {
  title: string;
  url: string;
  publisher: string | null;
  publishedAt: string | null;
}

export interface HealthUI {
  status: string;
  modelAvailable: boolean;
  searchConfigured: boolean;
  providers: Record<string, boolean>;
  raw: Record<string, unknown>;
}

export interface Signals {
  source: number;
  factdb: number;
  linguistic: number;
  clickbait: number;
}
export type Weights = Signals;

export interface Source {
  title: string;
  url: string;
  note: string;
}
export interface TransformerPrediction {
  name: string;
  kind: 'binary' | 'liar';
  prediction: string | null;
  probability: number | null; // model softmax score, not factual certainty
  status: string;
  reason?: string;
  tokenLimit?: number;
  truncated?: boolean;
}

export interface Analysis {
  id: string;
  text: string;
  score: number;
  verdict: Verdict;
  signals: Signals;
  phrases: string[];
  sources: Source[];
  ts: number;
  status: 'demo' | 'classified' | 'verified' | 'insufficient-evidence';
  explanation: string;
  confidence: number | null;
  modelPrediction?: 'Real' | 'Fake' | null;
  modelPredictions?: {name:string; prediction:'Real'|'Fake'|null; status:string}[];
  modelVotes?: Record<string,number>;
  transformerPredictions?: TransformerPrediction[];
  binaryEnsemblePrediction?: 'Real' | 'Fake' | null;
  binaryEnsembleVotes?: Record<string,number>;
  binaryModelsAvailable?: number;
  modelMargin?: number | null;
  modelTerms?: {term:string; weight:number}[];
  researchStatus?: {web:string; factcheck:string; public?:string};
  agentTrace?: {agent:string;status:string}[];
  category?: string;
  attachment?: {name:string; type?:string; size:number};
  /** Present for real backend verifications; absent for demo/legacy records. */
  report?: VerifyReportUI;
  inputKind?: 'text' | 'url' | 'file';
}
export type UserRole = 'user' | 'admin' | 'moderator' | 'fact_checker';
export interface User {
  /** Backend user id (server account). */
  id?: string;
  role: UserRole;
  name: string;
  email: string;
}

export interface PickedFile { name: string; uri: string; type?: string; size?: number }
