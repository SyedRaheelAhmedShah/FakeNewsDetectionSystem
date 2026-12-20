/**
 * Source profile — how credible one publisher/domain has been.
 *
 * Works today from this device alone: sourceProfileFromAnalyses aggregates
 * the user's own saved reports and the UI labels it exactly that
 * ("From your saved reports"). The backend profile (aggregate across all
 * backend reports) is fetched best-effort and replaces the local aggregate
 * only when it actually returns; a 404/501 shows an honest pending note.
 * Credibility here is evidence-source credibility from past checks — it is
 * context for reading evidence, never a verdict by itself.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import {
  ChevronRight, Globe, History as HistoryIcon, Newspaper, Scale,
  ShieldCheck, TrendingUp,
} from 'lucide-react-native';
import {
  Banner, Bar, Body, Btn, Card, Chip, EmptyState, Eyebrow, H2, Row, Screen,
} from '../../components/common/ui';
import { errorMessage, formatDateTime, formatPercent, humanize } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';
import { getSourceProfile, sourceProfileFromAnalyses } from '../../services/featuresApi';
import { isBackendPendingError } from '../../services/discuss';
import type { SourceHistoryPoint, SourceProfile } from '../../types/features';

type BackendState = 'loading' | 'live' | 'pending' | 'error' | 'skipped';

function normalizeDomain(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
}

/** Credibility history as an SVG line + bars. Points are real aggregates
 *  from the profile; with fewer than two points we say so instead of
 *  drawing a trend that does not exist. */
function CredibilityChart({ history }: { history: SourceHistoryPoint[] }) {
  const { c } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.max(240, Math.min(windowWidth - 96, 560));
  const height = 150;
  const padX = 10;
  const padTop = 14;
  const padBottom = 22;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const points = useMemo(
    () =>
      [...history]
        .filter(p => Number.isFinite(p.score) && Number.isFinite(Date.parse(p.at)))
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    [history],
  );

  if (points.length < 2) {
    return (
      <Body muted style={typeScale.bodySmall}>
        {points.length === 1
          ? 'Only one credibility point so far — a trend line needs at least two checks involving this source.'
          : 'No credibility history yet. It builds up as this source appears in more checked reports.'}
      </Body>
    );
  }

  const coords = points.map((p, i) => ({
    x: padX + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW),
    y: padTop + (1 - Math.max(0, Math.min(1, p.score))) * innerH,
    score: p.score,
    at: p.at,
  }));
  const line = coords.map(p => `${p.x},${p.y}`).join(' ');
  const barW = Math.max(4, Math.min(18, innerW / points.length - 6));
  const first = points[0];
  const last = points[points.length - 1];
  const summary = `Credibility history, ${points.length} points, from ${formatPercent(first.score)} on ${formatDateTime(first.at)} to ${formatPercent(last.score)} on ${formatDateTime(last.at)}.`;

  return (
    <View style={{ gap: space(6) }}>
      <View accessible accessibilityLabel={summary} accessibilityRole="image">
        <Svg width={width} height={height}>
          {/* gridlines at 0 / 50 / 100% */}
          {[0, 0.5, 1].map(level => {
            const y = padTop + (1 - level) * innerH;
            return (
              <Line
                key={level}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke={c.line}
                strokeWidth={1}
                strokeDasharray={level === 0 ? undefined : '4 4'}
              />
            );
          })}
          {coords.map((p, i) => (
            <Rect
              key={`bar-${i}`}
              x={p.x - barW / 2}
              y={p.y}
              width={barW}
              height={padTop + innerH - p.y}
              rx={3}
              fill={c.pri}
              opacity={0.16}
            />
          ))}
          <Polyline
            points={line}
            fill="none"
            stroke={c.pri}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {coords.map((p, i) => (
            <Circle
              key={`pt-${i}`}
              cx={p.x}
              cy={p.y}
              r={i === coords.length - 1 ? 5 : 3.5}
              fill={c.surf}
              stroke={c.pri}
              strokeWidth={2}
            />
          ))}
        </Svg>
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body muted style={typeScale.caption}>
          {formatDateTime(first.at)} · {formatPercent(first.score)}
        </Body>
        <Body muted style={typeScale.caption}>
          {formatDateTime(last.at)} · {formatPercent(last.score)}
        </Body>
      </Row>
    </View>
  );
}

export default function SourceProfileScreen({ domain: domainProp }: { domain?: string }) {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const items = useAppSelector(s => s.history.items);
  const user = useAppSelector(s => s.auth.user);
  const [pickedDomain, setPickedDomain] = useState<string>('');
  const domain = normalizeDomain(domainProp) || pickedDomain;

  const [backendProfile, setBackendProfile] = useState<SourceProfile | null>(null);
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

  // Domains present in saved evidence, most frequent first (picker + fallback).
  const knownDomains = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const ev of item.report?.evidence ?? []) {
        const d = normalizeDomain(ev.domain ?? undefined);
        if (d) counts.set(d, (counts.get(d) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([d, count]) => ({ domain: d, count }));
  }, [items]);

  const localProfile = useMemo<SourceProfile | null>(
    () => (domain ? sourceProfileFromAnalyses(domain, items) : null),
    [domain, items],
  );
  const profile = backendProfile ?? localProfile;
  const displayName = user?.name ?? 'VeriCheck user';

  const loadBackend = useCallback(
    async (manual: boolean) => {
      if (!domain) {
        setBackendState('skipped');
        return;
      }
      if (manual) setRefreshing(true);
      else setBackendState('loading');
      try {
        const remote = await getSourceProfile(domain, { displayName });
        if (!mounted.current) return;
        setBackendProfile(remote);
        setBackendState('live');
        setBackendError(null);
      } catch (e) {
        if (!mounted.current) return;
        setBackendProfile(null);
        if (isBackendPendingError(e)) {
          setBackendState('pending');
          setBackendError(null);
        } else {
          setBackendState('error');
          setBackendError(errorMessage(e, 'Could not load the backend source profile.'));
        }
      } finally {
        if (mounted.current) setRefreshing(false);
      }
    },
    [domain, displayName],
  );

  useEffect(() => {
    setBackendProfile(null);
    void loadBackend(false);
  }, [loadBackend]);

  if (!domain) {
    return (
      <Screen>
        <View style={{ gap: space(6) }}>
          <Eyebrow>Source profiles</Eyebrow>
          <H2>Pick a source</H2>
          <Body muted>
            Profiles are built from the evidence in your saved reports: how
            often a source supported, contradicted, or added context to
            checked claims, and its credibility over time.
          </Body>
        </View>
        {knownDomains.length === 0 ? (
          <Card animate={false}>
            <EmptyState
              title="No sources in your reports yet"
              message="Verify a claim with retrieved evidence first — its sources will appear here with credibility profiles."
              iconNode={<Newspaper color={c.pri} size={26} />}
              actionTitle="Verify a claim"
              onAction={() => nav.navigate('Scanner')}
            />
          </Card>
        ) : (
          <Card animate={false} style={{ gap: space(4) }}>
            {knownDomains.slice(0, 30).map(({ domain: d, count }) => (
              <Pressable
                key={d}
                onPress={() => setPickedDomain(d)}
                accessibilityRole="button"
                accessibilityLabel={`Open source profile for ${d}, ${count} evidence item${count === 1 ? '' : 's'} in your reports`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space(12),
                  minHeight: tokens.touch + 8,
                  paddingVertical: space(8),
                  opacity: pressed ? tokens.opacity.pressed : 1,
                })}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: tokens.radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: c.primarySoft,
                  }}>
                  <Globe color={c.pri} size={tokens.size.icon} />
                </View>
                <View style={{ flex: 1, gap: space(2) }}>
                  <Body style={typeScale.bodyStrong}>{d}</Body>
                  <Body muted style={typeScale.caption}>
                    {count} evidence item{count === 1 ? '' : 's'} in your reports
                  </Body>
                </View>
                <ChevronRight color={c.muted} size={tokens.size.icon} />
              </Pressable>
            ))}
          </Card>
        )}
        <Btn
          title="About evidence sources"
          variant="secondary"
          onPress={() => nav.navigate('Sources')}
        />
      </Screen>
    );
  }

  const totalRelations = profile
    ? profile.supportsCount + profile.contradictsCount + profile.neutralCount
    : 0;
  const relationBar = (label: string, count: number, color: string) => (
    <View key={label} style={{ gap: space(5) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body style={typeScale.bodySmall}>{label}</Body>
        <Body muted style={typeScale.caption}>
          {count}
          {totalRelations > 0 ? ` · ${Math.round((count / totalRelations) * 100)}%` : ''}
        </Body>
      </Row>
      <Bar
        value={totalRelations > 0 ? (count / totalRelations) * 100 : 0}
        color={color}
        label={`${label}: ${count} of ${totalRelations}`}
      />
    </View>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={() => void loadBackend(true)}>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Source profile</Eyebrow>
        <H2>{profile?.publisher ?? domain}</H2>
        <Body muted>{domain}</Body>
        <Row style={{ flexWrap: 'wrap', gap: space(8) }}>
          <Chip
            label={
              profile?.origin === 'backend'
                ? 'Backend profile'
                : 'From your saved reports'
            }
            color={profile?.origin === 'backend' ? c.ok : c.pri}
          />
          {profile?.credibilityCategory ? (
            <Chip
              label={`Credibility: ${humanize(profile.credibilityCategory)}`}
              color={c.muted}
            />
          ) : null}
        </Row>
      </View>

      {backendState === 'pending' ? (
        <Banner
          tone="info"
          title="Backend profile pending"
          message="Showing the profile computed on-device from your saved reports only. The backend aggregate across all checked reports arrives with the backend phase."
        />
      ) : null}
      {backendState === 'error' && backendError ? (
        <Banner
          tone="warning"
          title="Backend profile unavailable"
          message={`${backendError} Showing the profile from your saved reports instead.`}
          actionTitle="Retry"
          onAction={() => void loadBackend(true)}
        />
      ) : null}
      {backendState === 'loading' ? (
        <View accessibilityLiveRegion="polite">
          <Body muted style={typeScale.caption}>
            Checking for a backend profile…
          </Body>
        </View>
      ) : null}

      {!profile || profile.totalReports === 0 ? (
        <Card animate={false}>
          <EmptyState
            title="No data for this source yet"
            message={`"${domain}" has not appeared as evidence in ${backendState === 'live' ? 'any backend report' : 'your saved reports'} yet, so there is no credibility score to show. Scores are never invented.`}
            iconNode={<ShieldCheck color={c.pri} size={26} />}
            actionTitle="Verify a claim"
            onAction={() => nav.navigate('Scanner')}
          />
        </Card>
      ) : (
        <>
          <Card animate={false} style={{ gap: space(12) }}>
            <Row style={{ gap: space(16), alignItems: 'center' }}>
              <View
                accessible
                accessibilityLabel={
                  profile.credibilityScore != null
                    ? `Credibility score ${formatPercent(profile.credibilityScore)}`
                    : 'Credibility score unavailable'
                }
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 42,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.primarySoft,
                  borderWidth: tokens.border.thin,
                  borderColor: c.line,
                }}>
                <Body style={{ ...typeScale.h2, color: c.pri }}>
                  {formatPercent(profile.credibilityScore) ?? '—'}
                </Body>
                <Body muted style={typeScale.caption}>
                  credibility
                </Body>
              </View>
              <View style={{ flex: 1, gap: space(6) }}>
                <Body style={typeScale.bodyStrong}>
                  In {profile.totalReports} report{profile.totalReports === 1 ? '' : 's'}
                </Body>
                {profile.summary ? (
                  <Body muted style={typeScale.bodySmall}>
                    {profile.summary}
                  </Body>
                ) : null}
              </View>
            </Row>
            <View style={{ gap: space(10) }}>
              {relationBar('Supported the claim', profile.supportsCount, c.likelyReal)}
              {relationBar('Contradicted the claim', profile.contradictsCount, c.likelyFalse)}
              {relationBar('Neutral / context', profile.neutralCount, c.muted)}
            </View>
            <Body muted style={typeScale.caption}>
              Relation counts describe how this source's evidence related to
              the claims checked — a source can be credible and still
              contradict a false claim.
            </Body>
          </Card>

          <Card animate={false} style={{ gap: space(10) }}>
            <Row style={{ gap: space(10) }}>
              <TrendingUp color={c.pri} size={tokens.size.icon} />
              <Body style={typeScale.h3}>Credibility history</Body>
            </Row>
            <CredibilityChart history={profile.history ?? []} />
          </Card>

          <Card animate={false} style={{ gap: space(6) }}>
            <Row style={{ gap: space(10) }}>
              <HistoryIcon color={c.pri} size={tokens.size.icon} />
              <Body style={typeScale.h3}>Recent reports with this source</Body>
            </Row>
            {(profile.recentReports ?? []).length === 0 ? (
              <Body muted style={typeScale.bodySmall}>
                No recent reports list is available for this source yet.
              </Body>
            ) : (
              profile.recentReports.map(report => (
                <Pressable
                  key={report.reportId}
                  onPress={() =>
                    nav.navigate('ScanResult', { resultId: report.reportId })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Open report: ${report.title}. Verdict ${report.verdictLabel}. ${formatDateTime(report.at)}`}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space(12),
                    minHeight: tokens.touch + 8,
                    paddingVertical: space(8),
                    opacity: pressed ? tokens.opacity.pressed : 1,
                  })}>
                  <View style={{ flex: 1, gap: space(3) }}>
                    <Body numberOfLines={2} style={typeScale.bodyStrong}>
                      {report.title}
                    </Body>
                    <Body muted style={typeScale.caption}>
                      {formatDateTime(report.at)}
                    </Body>
                  </View>
                  <Chip label={report.verdictLabel} color={c.pri} />
                  <ChevronRight color={c.muted} size={tokens.size.icon} />
                </Pressable>
              ))
            )}
          </Card>
        </>
      )}

      <Row style={{ gap: space(10), alignItems: 'stretch' }}>
        <View style={{ flex: 1 }}>
          <Btn
            title="All sources"
            variant="secondary"
            iconNode={<Scale color={c.text} size={tokens.size.icon} />}
            onPress={() => nav.navigate('Sources')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Btn
            title="Saved reports"
            variant="secondary"
            onPress={() => nav.navigate('Saved')}
          />
        </View>
      </Row>
    </Screen>
  );
}
