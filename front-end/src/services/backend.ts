/**
 * Typed functions for every real FastAPI route (docs/api_contract.md).
 * All accept {signal, timeoutMs} (see api.RequestOptions); all throw ApiError
 * with a user-readable message. Response JSON is mapped/validated by
 * adapter.ts — malformed payloads become ApiError kind 'validation' instead
 * of reaching the UI as guessed data.
 *
 * Timeouts: health/models/extract-claims 5-15s, predict 15s, search and
 * headlines 20s, verify 120s (several provider searches + page fetches),
 * verify/file 180s (extraction + verification), history/report 15s.
 */
import type { Analysis, ClaimUI, HeadlineUI, HealthUI, ModelAnalysisUI, PickedFile, VerifyReportUI } from '../types';
import { apiDelete, apiGet, apiPost, ApiError, RequestOptions } from './api';
import { getAccessToken } from './authTokens';
import { getGuestId } from './guest';

/** Guest searches carry a guest id so the backend can count them.
 *  Logged-in users send their token instead and are not limited. */
async function guestHeaders(opts?: RequestOptions): Promise<RequestOptions> {
  if (getAccessToken()) return opts ?? {};
  try {
    return { ...opts, headers: { ...opts?.headers, 'X-Guest-Id': await getGuestId() } };
  } catch {
    return opts ?? {};
  }
}
import {
  AdapterValidationError, analysisFromHistorySummary, mapClaimsResponse,
  mapExtraction, mapHeadlines, mapHealth, mapHistorySummaries, mapModelAnalysis,
  mapModels, mapSearchOutcome, mapVerifyReport,
  ExtractionUI, HistorySummaryUI, ModelsUI, SearchOutcomeUI,
} from './adapter';

export type { RequestOptions };
export type { ExtractionUI, HistorySummaryUI, ModelsUI, SearchOutcomeUI };

const TIMEOUTS = {
  health: 5000, models: 5000, predict: 15000, extractClaims: 15000,
  search: 20000, headlines: 20000, verify: 120000, verifyFile: 180000,
  extract: 60000, history: 15000,
} as const;

function map<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof AdapterValidationError) throw new ApiError('validation', e.message);
    throw e;
  }
}

function cleanText(text: string): string {
  const clean = (text ?? '').trim();
  if (!clean) throw new ApiError('validation', 'Enter some text to verify.');
  if (clean.length > 20000) {
    throw new ApiError('validation', 'Text is too long — the backend accepts at most 20,000 characters. Shorten it and try again.');
  }
  return clean;
}

function cleanUrl(url: string): string {
  const clean = (url ?? '').trim();
  if (!/^https?:\/\/[^\s]+$/i.test(clean)) {
    throw new ApiError('validation', 'Enter a valid http(s) URL to verify.');
  }
  return clean;
}

const MIME_BY_EXT: Record<string, string> = {
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/html', htm: 'text/html',
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
};

export function mimeTypeForFile(file: PickedFile): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function fileFormData(file: PickedFile): FormData {
  const form = new FormData();
  // React Native FormData file part shape: {uri, name, type}.
  form.append('file', { uri: file.uri, name: file.name, type: mimeTypeForFile(file) } as unknown as Blob);
  return form;
}

export async function getHealth(opts?: RequestOptions): Promise<HealthUI> {
  const data = await apiGet<unknown>('/health', { timeoutMs: TIMEOUTS.health, ...opts });
  return map(() => mapHealth(data));
}

export async function getModels(opts?: RequestOptions): Promise<ModelsUI> {
  const data = await apiGet<unknown>('/models', { timeoutMs: TIMEOUTS.models, ...opts });
  return map(() => mapModels(data));
}

/** ML writing-style prediction only — never present this as the verdict. */
export async function predict(text: string, opts?: RequestOptions): Promise<ModelAnalysisUI> {
  const data = await apiPost<unknown>('/predict', { text: cleanText(text) }, { timeoutMs: TIMEOUTS.predict, ...opts });
  return mapModelAnalysis(data);
}

export async function predictBatch(texts: string[], opts?: RequestOptions): Promise<ModelAnalysisUI[]> {
  const cleaned = texts.map(cleanText);
  const data = await apiPost<{ predictions?: unknown[] }>('/predict/batch', { texts: cleaned }, { timeoutMs: TIMEOUTS.predict, ...opts });
  if (!data || !Array.isArray(data.predictions)) {
    throw new ApiError('validation', 'Backend returned invalid batch predictions.');
  }
  return data.predictions.map(mapModelAnalysis);
}

export async function extractClaims(
  text: string, opts?: RequestOptions,
): Promise<{ claims: ClaimUI[]; method: string }> {
  const data = await apiPost<unknown>('/extract-claims', { text: cleanText(text) }, { timeoutMs: TIMEOUTS.extractClaims, ...opts });
  return map(() => mapClaimsResponse(data));
}

export async function searchEvidence(
  query: string, opts?: RequestOptions & { maxResults?: number },
): Promise<SearchOutcomeUI> {
  const clean = (query ?? '').trim();
  if (clean.length < 2) throw new ApiError('validation', 'Enter a search query of at least 2 characters.');
  const { maxResults, ...rest } = opts ?? {};
  const data = await apiPost<unknown>('/search',
    { query: clean.slice(0, 500), max_results: Math.min(Math.max(maxResults ?? 5, 1), 10) },
    { timeoutMs: TIMEOUTS.search, ...rest });
  return map(() => mapSearchOutcome(data));
}

/** Keyless Google News RSS top headlines (headline-only, unverified). */
export async function getTopHeadlines(
  opts?: RequestOptions & { maxResults?: number },
): Promise<HeadlineUI[]> {
  const { maxResults, ...rest } = opts ?? {};
  const data = await apiGet<unknown>('/news/top-headlines', {
    timeoutMs: TIMEOUTS.headlines,
    params: { max_results: Math.min(Math.max(maxResults ?? 10, 1), 50) },
    ...rest,
  });
  return map(() => mapHeadlines(data));
}

export async function verifyText(
  text: string, opts?: RequestOptions & { maxQueries?: number },
): Promise<VerifyReportUI> {
  const { maxQueries, ...rest } = opts ?? {};
  const data = await apiPost<unknown>('/verify',
    { text: cleanText(text), ...(maxQueries ? { max_queries: maxQueries } : {}) },
    { timeoutMs: TIMEOUTS.verify, ...(await guestHeaders(rest)) });
  return map(() => mapVerifyReport(data));
}

export async function verifyUrl(
  url: string, opts?: RequestOptions & { maxQueries?: number },
): Promise<VerifyReportUI> {
  const { maxQueries, ...rest } = opts ?? {};
  const data = await apiPost<unknown>('/verify/url',
    { url: cleanUrl(url), ...(maxQueries ? { max_queries: maxQueries } : {}) },
    { timeoutMs: TIMEOUTS.verify, ...(await guestHeaders(rest)) });
  return map(() => mapVerifyReport(data));
}

export async function verifyFile(file: PickedFile, opts?: RequestOptions): Promise<VerifyReportUI> {
  const data = await apiPost<unknown>('/verify/file', fileFormData(file), { timeoutMs: TIMEOUTS.verifyFile, ...(await guestHeaders(opts)) });
  return map(() => mapVerifyReport(data));
}

export async function extractFile(file: PickedFile, opts?: RequestOptions): Promise<ExtractionUI> {
  const data = await apiPost<unknown>('/extract', fileFormData(file), { timeoutMs: TIMEOUTS.extract, ...opts });
  return map(() => mapExtraction(data));
}

export async function extractUrl(url: string, opts?: RequestOptions): Promise<ExtractionUI> {
  const data = await apiPost<unknown>('/extract/url', { url: cleanUrl(url) }, { timeoutMs: TIMEOUTS.extract, ...opts });
  return map(() => mapExtraction(data));
}

/** Full stored report; ApiError kind 'http' status 404 if it was deleted. */
export async function getReport(verificationId: string, opts?: RequestOptions): Promise<VerifyReportUI> {
  const data = await apiGet<unknown>(`/report/${encodeURIComponent(verificationId)}`, { timeoutMs: TIMEOUTS.history, ...opts });
  return map(() => mapVerifyReport(data));
}

export async function getHistorySummaries(
  opts?: RequestOptions & { limit?: number },
): Promise<HistorySummaryUI[]> {
  const { limit, ...rest } = opts ?? {};
  const data = await apiGet<unknown>('/history', {
    timeoutMs: TIMEOUTS.history,
    params: { limit: Math.min(Math.max(limit ?? 50, 1), 500) },
    ...rest,
  });
  return map(() => mapHistorySummaries(data));
}

/** History as Analysis records (summaries only — report is undefined until
 *  the full report is fetched with getReport). Backend history is not
 *  per-user: the backend has no accounts, so this is the server's history. */
export async function getHistory(
  opts?: RequestOptions & { limit?: number },
): Promise<Analysis[]> {
  const summaries = await getHistorySummaries(opts);
  return summaries.map(analysisFromHistorySummary);
}

export async function deleteHistoryItem(
  verificationId: string, opts?: RequestOptions,
): Promise<{ deleted: boolean; verificationId: string }> {
  const data = await apiDelete<{ deleted?: unknown; verification_id?: unknown }>(
    `/history/${encodeURIComponent(verificationId)}`, { timeoutMs: TIMEOUTS.history, ...opts });
  return {
    deleted: data?.deleted === true,
    verificationId: typeof data?.verification_id === 'string' ? data.verification_id : verificationId,
  };
}
