import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FileQuestion } from 'lucide-react-native';
import type { RootParamList } from '../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { upsertScan } from '../../store/slices/historySlice';
import { fetchFullReport } from '../../services/reportDatabase';
import {
  Banner,
  Body,
  Btn,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  SkeletonRows,
} from '../../components/common/ui';
import { errorMessage } from '../../components/common/sections';
import { space, useTheme } from '../../theme';
import ResultView from './ResultView';

/**
 * Shows a stored result. Backend history items are summaries (no evidence),
 * and deep links may reference reports not in local state at all — in both
 * cases the full report is fetched lazily via GET /report/{id}
 * (reportDatabase.fetchFullReport) and upserted into Redux. A 404 means the
 * report was deleted on the backend; that is shown honestly, with retry.
 */
export default function ScanResultScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootParamList, 'ScanResult'>) {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const resultId = route.params.resultId;
  const result = useAppSelector(s => s.history.items.find(i => i.id === resultId));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const attemptedFor = useRef<string | null>(null);

  // A local record needs the backend only if it is a backend history summary
  // (no evidence attached yet). Demo/legacy/full records render as-is.
  const needsFetch =
    !result ||
    (result.status !== 'demo' &&
      !result.report &&
      result.explanation.startsWith('Summary from backend history'));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const full = await fetchFullReport(resultId);
      dispatch(upsertScan(full));
    } catch (e) {
      const status = (e as { status?: number })?.status;
      if (status === 404) setNotFound(true);
      else setError(errorMessage(e, 'Could not load this report from the backend.'));
    } finally {
      setLoading(false);
    }
  }, [dispatch, resultId]);

  useEffect(() => {
    if (!needsFetch || attemptedFor.current === resultId) return;
    attemptedFor.current = resultId;
    void load();
  }, [needsFetch, resultId, load]);

  const retry = useCallback(() => {
    attemptedFor.current = null;
    void load();
  }, [load]);

  if (result) {
    const topNotice = loading ? (
      <Card style={{ gap: space(10) }} animate={false}>
        <Body style={{ fontWeight: '700' }}>Loading full evidence report…</Body>
        <SkeletonRows rows={2} />
      </Card>
    ) : notFound ? (
      <Banner
        tone="warning"
        title="Full report no longer on the backend"
        message="This report was deleted or pruned on the server, so only the local summary below remains."
      />
    ) : error ? (
      <Banner
        tone="error"
        title="Could not load the full report"
        message={`${error} Showing the local summary below.`}
        actionTitle="Retry"
        onAction={retry}
      />
    ) : null;
    return (
      <ResultView
        a={result}
        topNotice={topNotice}
        onBack={() => navigation.goBack()}
        onDiscuss={() => navigation.navigate('ResultChat', { resultId: result.id })}
        onTimeline={() => navigation.navigate('Timeline', { resultId: result.id })}
      />
    );
  }

  return (
    <Screen>
      {loading ? (
        <Card style={{ gap: space(12) }}>
          <Body style={{ fontWeight: '700' }}>Loading report from the backend…</Body>
          <SkeletonRows rows={4} />
        </Card>
      ) : notFound ? (
        <Card>
          <EmptyState
            title="Report no longer available"
            message="This report was deleted or pruned on the backend and is not stored on this device."
            iconNode={<FileQuestion color={c.muted} size={26} />}
            actionTitle="Back"
            onAction={() => navigation.goBack()}
          />
        </Card>
      ) : (
        <Card style={{ gap: space(8) }}>
          <ErrorState
            title="Result unavailable"
            message={error ?? 'This result is not stored on this device and could not be loaded.'}
            onRetry={retry}
          />
          <Btn title="Back" variant="ghost" onPress={() => navigation.goBack()} />
        </Card>
      )}
    </Screen>
  );
}
