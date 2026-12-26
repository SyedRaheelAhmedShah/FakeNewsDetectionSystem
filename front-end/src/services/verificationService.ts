/**
 * Verification entry points used by screens. Real verification always goes to
 * the FastAPI backend (POST /verify, /verify/url, /verify/file) regardless of
 * the local-auth preview flag. demoAnalysis is the ONLY demo path and is
 * labelled as such (status 'demo', verdict 'Unverified', no evidence).
 *
 * The legacy `weights` argument is accepted for signature compatibility but
 * intentionally unused: the backend decision (evidence support/contradict
 * scores vs its strong threshold) is not user-weighted, and pretending the
 * sliders change the verdict would be dishonest.
 */
import { appConfig } from '../config/app';
import type { Analysis, PickedFile, Weights } from '../types';
import { ApiError, RequestOptions } from './api';
import { analysisFromReport } from './adapter';
import * as backend from './backend';
import { getAccessToken } from './authTokens';
import { checkGuestCanSearch, recordGuestSearch } from './guest';

/** Guests get 3 searches. Logged-in users are not counted. */
async function guestGate<T>(run: () => Promise<T>): Promise<T> {
  if (getAccessToken()) return run();
  await checkGuestCanSearch();
  const result = await run();
  await recordGuestSearch();
  return result;
}

export type VerifyStage = 'extracting' | 'verifying' | 'done';
export interface VerifyOptions extends RequestOptions {
  maxQueries?: number;
  /** Honest coarse stages around the single backend request; the backend
   *  does not stream internal progress, so no finer stages are reported. */
  onStage?: (stage: VerifyStage) => void;
}

let sequence = 0;

/** DEMO ONLY: illustrative wording-pattern scan. Retrieves no evidence, runs
 *  no model, and must always be labelled as a demo in the UI. */
export function demoAnalysis(text: string): Analysis {
  const clean = text.trim();
  if (!clean || clean.length > appConfig.limits.claim) {
    throw new Error(`Enter between 1 and ${appConfig.limits.claim.toLocaleString()} characters.`);
  }
  const phrases = [...new Set(clean.match(/shocking|miracle cure|share before|you won[’']t believe|one weird trick/gi) ?? [])];
  const ts = Date.now();
  return {
    id: `demo-${ts}-${++sequence}`, text: clean, ts, verdict: 'Unverified', status: 'demo', confidence: null,
    score: 0, signals: { source: 0, factdb: 0, linguistic: 0, clickbait: Math.min(100, phrases.length * 25) },
    phrases, sources: [],
    explanation: 'Demo only — no evidence was retrieved and no model was run. Wording patterns are illustrative and cannot establish truth.',
  };
}

function cleanClaim(text: string): string {
  const clean = (text ?? '').trim();
  if (!clean || clean.length > appConfig.limits.claim) {
    throw new ApiError('validation', `Enter between 1 and ${appConfig.limits.claim.toLocaleString()} characters.`);
  }
  return clean;
}

export async function verifyText(
  text: string, _weights?: Weights, opts?: VerifyOptions,
): Promise<Analysis> {
  const clean = cleanClaim(text);
  opts?.onStage?.('verifying');
  const report = await guestGate(() => backend.verifyText(clean, opts));
  opts?.onStage?.('done');
  return analysisFromReport(report, undefined, undefined, 'text');
}

export async function verifyUrlClaim(
  url: string, _weights?: Weights, opts?: VerifyOptions,
): Promise<Analysis> {
  opts?.onStage?.('extracting');
  const report = await guestGate(() => backend.verifyUrl(url.trim(), opts));
  opts?.onStage?.('done');
  return analysisFromReport(report, undefined, undefined, 'url');
}

export async function verifyFileClaim(
  file: PickedFile, _weights?: Weights, opts?: VerifyOptions,
): Promise<Analysis> {
  opts?.onStage?.('extracting');
  const report = await guestGate(() => backend.verifyFile(file, opts));
  opts?.onStage?.('done');
  return analysisFromReport(
    report, undefined,
    { name: file.name, type: file.type, size: file.size ?? 0 },
    'file',
  );
}
