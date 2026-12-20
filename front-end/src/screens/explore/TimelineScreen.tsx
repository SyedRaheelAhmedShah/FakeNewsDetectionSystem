/**
 * Claim timeline — how a checked claim unfolded.
 *
 * Works today from the saved report alone: timelineFromAnalysis derives
 * events on-device (claim, evidence, fact-checks, verdict) and they render
 * immediately. The backend timeline (GET claim timeline, contract phase) is
 * then fetched best-effort and merged/deduped by event id; until that
 * endpoint exists the screen says so instead of inventing events.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  BadgeCheck, ExternalLink, Flag, History as HistoryIcon, MessageCircle,
  Newspaper, RefreshCw, Scale, Waypoints,
} from 'lucide-react-native';
import {
  Banner, Body, Btn, Card, Chip, EmptyState, Eyebrow, H2, Row, Screen,
  VerdictBadge,
} from '../../components/common/ui';
import { errorMessage, formatDateTime, relativeTime } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';
import { getClaimTimeline, timelineFromAnalysis } from '../../services/featuresApi';
import { isBackendPendingError } from '../../services/discuss';
import type { TimelineEvent, TimelineEventKind } from '../../types/features';

type BackendState = 'loading' | 'live' | 'pending' | 'error' | 'skipped';

const KIND_META: Record<
  TimelineEventKind,
  { label: string; Icon: typeof Flag }
> = {
  claim: { label: 'Claim', Icon: Flag },
  evidence: { label: 'Evidence', Icon: Newspaper },
  factcheck: { label: 'Fact-check', Icon: BadgeCheck },
  verdict: { label: 'Verdict', Icon: Scale },
  update: { label: 'Update', Icon: RefreshCw },
};

function sortEvents(events: TimelineEvent[]): TimelineEvent[] {
  return [...events].sort((a, b) => {
    const ta = Date.parse(a.at);
    const tb = Date.parse(b.at);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id);
  });
}

export default function TimelineScreen({ resultId }: { resultId?: string }) {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const items = useAppSelector(s => s.history.items);
  const user = useAppSelector(s => s.auth.user);
  const analysis = resultId ? items.find(i => i.id === resultId) : items[0];

  const [backendEvents, setBackendEvents] = useState<TimelineEvent[]>([]);
  const [backendState, setBackendState] = useState<BackendState>('skipped');
  const [backendError, setBackendError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // On-device events render immediately — no waiting on the network.
  const localEvents = useMemo<TimelineEvent[]>(
    () => (analysis ? timelineFromAnalysis(analysis) : []),
    [analysis],
  );

  const events = useMemo(() => {
    const byId = new Map<string, TimelineEvent>();
    for (const event of localEvents) byId.set(event.id, event);
    // Backend copy wins on id collision (it may carry richer detail).
    for (const event of backendEvents) byId.set(event.id, event);
    return sortEvents([...byId.values()]);
  }, [localEvents, backendEvents]);

  const reportId = analysis?.id;
  const displayName = user?.name ?? 'VeriCheck user';

  const loadBackend = useCallback(
    async (manual: boolean) => {
      if (!reportId) {
        setBackendState('skipped');
        return;
      }
      if (manual) setRefreshing(true);
      else setBackendState('loading');
      try {
        const remote = await getClaimTimeline(reportId, { displayName });
        if (!mounted.current) return;
        setBackendEvents(Array.isArray(remote) ? remote : []);
        setBackendState('live');
        setBackendError(null);
      } catch (e) {
        if (!mounted.current) return;
        if (isBackendPendingError(e)) {
          setBackendState('pending');
          setBackendError(null);
        } else {
          setBackendState('error');
          setBackendError(errorMessage(e, 'Could not load the backend timeline.'));
        }
      } finally {
        if (mounted.current) setRefreshing(false);
      }
    },
    [reportId, displayName],
  );

  useEffect(() => {
    void loadBackend(false);
  }, [loadBackend]);

  const kindColor = (kind: TimelineEventKind) => {
    switch (kind) {
      case 'verdict':
        return c.pri;
      case 'factcheck':
        return c.ok;
      case 'claim':
        return c.warn;
      case 'update':
        return c.info;
      default:
        return c.muted;
    }
  };

  if (!analysis) {
    return (
      <Screen>
        <Eyebrow>Claim timeline</Eyebrow>
        <H2>How a claim unfolded</H2>
        <Card animate={false}>
          <EmptyState
            title="No report to build a timeline from"
            message="Verify a claim first. Its timeline is built from the saved report — the claim, the evidence retrieved, any fact-checks, and the verdict — with backend updates merged in when they exist."
            iconNode={<Waypoints color={c.pri} size={26} />}
            actionTitle="Verify a claim"
            onAction={() => nav.navigate('Scanner')}
          />
        </Card>
        <Btn
          title="Open saved reports"
          variant="secondary"
          iconNode={<HistoryIcon color={c.text} size={tokens.size.icon} />}
          onPress={() => nav.navigate('Saved')}
        />
      </Screen>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={() => void loadBackend(true)}>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Claim timeline</Eyebrow>
        <H2>How this claim unfolded</H2>
        <Body muted numberOfLines={3}>
          {analysis.text}
        </Body>
        <Row style={{ flexWrap: 'wrap', gap: space(8) }}>
          <VerdictBadge verdict={analysis.verdict} />
          <Chip
            label={
              backendState === 'live'
                ? 'Includes backend events'
                : 'From your saved report'
            }
            color={backendState === 'live' ? c.ok : c.pri}
          />
        </Row>
      </View>

      {backendState === 'pending' ? (
        <Banner
          tone="info"
          title="Backend timeline pending"
          message="Showing the timeline derived on-device from your saved report. Cross-report events (first appearance, later fact-checks, verdict updates) arrive when the backend timeline endpoint is implemented — nothing here is guessed."
        />
      ) : null}
      {backendState === 'error' && backendError ? (
        <Banner
          tone="warning"
          title="Backend timeline unavailable"
          message={`${backendError} The on-device timeline from your saved report is shown below.`}
          actionTitle="Retry"
          onAction={() => void loadBackend(true)}
        />
      ) : null}
      {backendState === 'loading' ? (
        <View accessibilityLiveRegion="polite">
          <Body muted style={typeScale.caption}>
            Checking for backend timeline events…
          </Body>
        </View>
      ) : null}

      {events.length === 0 ? (
        <Card animate={false}>
          <EmptyState
            title="No timeline events yet"
            message="This report has no dated claim, evidence, or verdict events to place on a timeline. Opening the full report may load its evidence, after which events appear here."
            iconNode={<Waypoints color={c.pri} size={26} />}
            actionTitle="Open full report"
            onAction={() => nav.navigate('ScanResult', { resultId: analysis.id })}
          />
        </Card>
      ) : (
        <Card animate={false} style={{ gap: 0 }}>
          {events.map((event, index) => {
            const meta = KIND_META[event.kind] ?? KIND_META.update;
            const color = kindColor(event.kind);
            const isLast = index === events.length - 1;
            const when = formatDateTime(event.at);
            const ago = relativeTime(event.at);
            return (
              <View
                key={event.id}
                style={{ flexDirection: 'row', gap: space(12) }}
                accessible
                accessibilityLabel={`${meta.label}: ${event.title}. ${when}${event.publisher ? `. ${event.publisher}` : ''}`}>
                {/* Rail: icon node + connecting line */}
                <View style={{ alignItems: 'center' }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.soft,
                      borderWidth: tokens.border.thin,
                      borderColor: c.line,
                    }}>
                    <meta.Icon color={color} size={18} />
                  </View>
                  {!isLast ? (
                    <View
                      style={{
                        width: 2,
                        flex: 1,
                        minHeight: space(18),
                        backgroundColor: c.line,
                      }}
                    />
                  ) : null}
                </View>
                <View
                  style={{
                    flex: 1,
                    gap: space(3),
                    paddingBottom: isLast ? 0 : space(18),
                  }}>
                  <Row style={{ flexWrap: 'wrap', gap: space(8) }}>
                    <Chip label={meta.label} color={color} />
                    <Body muted style={typeScale.caption}>
                      {when}
                      {ago && ago !== when ? ` · ${ago}` : ''}
                    </Body>
                  </Row>
                  <Body style={typeScale.bodyStrong}>{event.title}</Body>
                  {event.detail ? (
                    <Body muted style={typeScale.bodySmall}>
                      {event.detail}
                    </Body>
                  ) : null}
                  {event.publisher ? (
                    <Body muted style={typeScale.caption}>
                      {event.publisher}
                    </Body>
                  ) : null}
                  {event.url && /^https?:\/\//i.test(event.url) ? (
                    <Pressable
                      onPress={() =>
                        Linking.openURL(event.url as string).catch(() => undefined)
                      }
                      accessibilityRole="link"
                      accessibilityLabel={`Open source for: ${event.title}`}
                      hitSlop={6}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: space(5),
                        minHeight: 36,
                        alignSelf: 'flex-start',
                        opacity: pressed ? tokens.opacity.pressed : 1,
                      })}>
                      <ExternalLink color={c.pri} size={14} />
                      <Body style={{ ...typeScale.caption, fontWeight: '700', color: c.pri }}>
                        Open source
                      </Body>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>
      )}

      <Row style={{ gap: space(10), alignItems: 'stretch' }}>
        <View style={{ flex: 1 }}>
          <Btn
            title="Full report"
            variant="secondary"
            onPress={() => nav.navigate('ScanResult', { resultId: analysis.id })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Btn
            title="Discuss"
            variant="secondary"
            iconNode={<MessageCircle color={c.text} size={tokens.size.icon} />}
            onPress={() => nav.navigate('ResultChat', { resultId: analysis.id })}
          />
        </View>
      </Row>
    </Screen>
  );
}
