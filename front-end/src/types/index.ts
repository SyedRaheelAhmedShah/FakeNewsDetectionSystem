export type Verdict = 'Verified' | 'Misleading' | 'Likely False' | 'Unverified';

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
}
export type UserRole = 'user' | 'admin' | 'moderator' | 'fact_checker';
export interface User {
  role: UserRole;
  name: string;
  email: string;
}

export interface PickedFile { name: string; uri: string; type?: string; size?: number }
