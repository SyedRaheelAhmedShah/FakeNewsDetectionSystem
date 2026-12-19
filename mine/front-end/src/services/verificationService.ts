import { appConfig } from '../config/app';
import type { Analysis, Weights } from '../types';
import { api } from './api';
import {reportHeaders} from './reportDatabase';
let sequence = 0;
export function demoAnalysis(text: string): Analysis {
  const clean = text.trim();
  if (!clean || clean.length > appConfig.limits.claim) throw new Error(`Enter between 1 and ${appConfig.limits.claim.toLocaleString()} characters.`);
  const phrases = [...new Set(clean.match(/shocking|miracle cure|share before|you won[’']t believe|one weird trick/gi) ?? [])];
  const ts = Date.now();
  return { id: `${ts}-${++sequence}`, text: clean, ts, verdict: 'Unverified', status: 'demo', confidence: null,
    score: 0, signals: {source: 0, factdb: 0, linguistic: 0, clickbait: Math.min(100, phrases.length * 25)}, phrases, sources: [],
    explanation: `No evidence was retrieved. Wording patterns are illustrative only and cannot establish truth.` };
}
export async function verifyText(text: string, _weights: Weights): Promise<Analysis> {
  const clean = text.trim();
  if (!clean || clean.length > appConfig.limits.claim) throw new Error('Invalid claim length.');
  const {data} = await api.post<Analysis>('/api/v1/verify', {text:clean}, {headers:await reportHeaders(),timeout:180000});
  if (!data || typeof data.id !== 'string' || !['classified','verified','insufficient-evidence'].includes(data.status) || !['Verified','Likely False','Misleading','Unverified'].includes(data.verdict)) throw new Error('Invalid backend response.');
  return data;
}
