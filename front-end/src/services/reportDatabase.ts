/**
 * Backend history/reports (GET /history, GET /report/{id},
 * DELETE /history/{id}). There is no report token or session: the backend
 * has no auth, so history is the server's history, not per-user. The legacy
 * `email` argument is accepted for signature compatibility and ignored.
 */
import type { Analysis } from '../types';
import { ApiError, RequestOptions } from './api';
import { analysisFromReport } from './adapter';
import { deleteHistoryItem, getHistory, getReport } from './backend';

/** @deprecated No auth on the backend; always empty. Kept for old imports. */
export async function reportHeaders(_email?: string): Promise<Record<string, string>> {
  return {};
}

/**
 * Recent reports as Analysis summaries (report === undefined, confidence
 * null, score 0 — summaries carry no evidence). Fetch the full report lazily
 * with fetchFullReport() when an item is opened.
 */
export async function fetchReports(
  _email?: string,
  opts?: RequestOptions & { limit?: number },
): Promise<Analysis[]> {
  return getHistory({ limit: 100, ...opts });
}

/** Full report for one history item, as an Analysis with .report populated.
 *  Throws ApiError status 404 if the report was deleted on the backend. */
export async function fetchFullReport(id: string, opts?: RequestOptions): Promise<Analysis> {
  const report = await getReport(id, opts);
  return analysisFromReport(report);
}

const isNotFound = (e: unknown): boolean => e instanceof ApiError && e.status === 404;

/**
 * Delete one report, or (no id) clear all: every known backend history id is
 * deleted individually (there is no bulk endpoint). A 404 counts as already
 * deleted (e.g. a local/demo record that never reached the backend). If some
 * deletions fail for other reasons, throws an honest partial-failure error
 * after attempting all of them — it never claims success it did not get.
 */
export async function removeReport(id?: string, opts?: RequestOptions): Promise<void> {
  if (id) {
    try {
      await deleteHistoryItem(id, opts);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
    return;
  }
  const items = await fetchReports(undefined, { ...opts, limit: 500 });
  const failures: string[] = [];
  for (const item of items) {
    try {
      await deleteHistoryItem(item.id, opts);
    } catch (e) {
      if (!isNotFound(e)) failures.push(item.id);
    }
  }
  if (failures.length) {
    throw new ApiError(
      'http',
      `Could not delete ${failures.length} of ${items.length} reports from the backend. `
      + 'Check the backend connection and try again; the remaining reports are still on the server.',
    );
  }
}
