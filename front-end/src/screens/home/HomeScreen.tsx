import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Activity,
  Bookmark,
  ChevronRight,
  CircleCheck,
  Cpu,
  Globe,
  History as HistoryIcon,
  Newspaper,
  ScanSearch,
  Server,
  TriangleAlert,
  WifiOff,
} from 'lucide-react-native';
import type { MainTabParamList, RootParamList } from '../../navigation/types';
import {
  Banner,
  Body,
  Btn,
  Chip,
  EmptyState,
  Eyebrow,
  H1,
  Pill,
  PillRow,
  Row,
  Screen,
  Skeleton,
  SkeletonRows,
  VerdictBadge,
} from '../../components/common/ui';
import {
  HeadlineItem,
  Notice,
  SectionCard,
  StatGrid,
  StatTile,
  relativeTime,
  useHeadlines,
  useHealth,
} from '../../components/common/sections';
import { appConfig } from '../../config/app';
import { USE_MOCK, getApiBaseUrl } from '../../config';
import { space, tokens, typeScale, useTheme, verdictColor } from '../../theme';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { setCategory } from '../../store/slices/historySlice';
import { setHomeCategory } from '../../store/slices/settingsSlice';
import type { Verdict } from '../../types';

const RECENT_LIMIT = 3;
const HEADLINE_LIMIT = 5;

export default function HomeScreen({
  navigation,
}: BottomTabScreenProps<MainTabParamList, 'Home'>) {
  const { c } = useTheme();
  const rootNavigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const dispatch = useAppDispatch();
  const items = useAppSelector(s => s.history.items);
  const bookmarkIds = useAppSelector(s => s.history.bookmarkIds);
  const category = useAppSelector(s => s.settings.homeCategory);
  const [quickClaim, setQuickClaim] = useState('');

  const health = useHealth();
  const headlines = useHeadlines();
  const [refreshing, setRefreshing] = useState(false);

  // Re-check backend status whenever Home regains focus (cheap /health call),
  // so starting the backend and returning here clears the offline state.
  const healthRefresh = health.refresh;
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      // Skip the first focus: useHealth already loads on mount.
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      void healthRefresh();
    }, [healthRefresh]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([health.refresh(), headlines.refresh()]);
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [health.refresh, headlines.refresh]);

  const recent = useMemo(
    () => [...items].sort((a, b) => b.ts - a.ts).slice(0, RECENT_LIMIT),
    [items],
  );
  // Demo records are excluded so they never count as real verdicts.
  const real = useMemo(() => items.filter(i => i.status !== 'demo'), [items]);
  const countVerdict = (v: Verdict, legacy?: Verdict) =>
    real.filter(i => i.verdict === v || (legacy != null && i.verdict === legacy)).length;
  const legacyCount = real.filter(
    i => i.verdict === 'Verified' || i.verdict === 'Misleading',
  ).length;

  const openScannerWith = useCallback(
    (claim: string) => {
      navigation.navigate('Scanner', { claim, requestId: Date.now() });
    },
    [navigation],
  );

  const providers = health.data?.providers ?? {};
  const providerEntries = Object.entries(providers);
  const providersConfigured = providerEntries.filter(([, on]) => on).length;

  return (
    <Screen refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <View style={{ gap: space(4) }}>
        <Eyebrow>Evidence-based fact checking</Eyebrow>
        <H1>VeriCheck</H1>
        <Body muted>Check a claim before you share it.</Body>
      </View>

      {USE_MOCK ? (
        <Notice
          tone="warning"
          message="Demo sign-in is simulated on this device. Verification itself uses the real backend below."
        />
      ) : null}

      {/* Backend status */}
      <SectionCard
        title="Backend status"
        subtitle={getApiBaseUrl()}
        action={
          health.loading ? null : (
            <Chip
              label={health.error ? 'Offline' : 'Online'}
              color={health.error ? c.bad : c.ok}
              iconNode={
                health.error ? (
                  <WifiOff color={c.bad} size={13} />
                ) : (
                  <CircleCheck color={c.ok} size={13} />
                )
              }
            />
          )
        }>
        {health.loading ? (
          <View accessible accessibilityLabel="Checking backend status" style={{ gap: space(8) }}>
            <Skeleton height={15} width="70%" />
            <Skeleton height={15} width="52%" />
          </View>
        ) : health.error || !health.data ? (
          <View style={{ gap: space(10) }}>
            <Banner
              tone="error"
              title="Backend unreachable"
              message={
                health.error ??
                'Could not reach the VeriCheck backend. Start FastAPI (uvicorn vericheck.backend.app:app --host 0.0.0.0 --port 8000), check the backend URL in Settings, then retry. Android emulator: http://10.0.2.2:8000.'
              }
              actionTitle="Retry connection"
              onAction={() => void health.refresh()}
            />
            <Body muted style={typeScale.caption}>
              Verification needs the backend — no verdict is guessed on the device.
            </Body>
          </View>
        ) : (
          <View style={{ gap: space(10) }}>
            <Row style={{ gap: space(10) }}>
              <Server color={c.pri} size={tokens.size.icon} />
              <Body style={{ flex: 1, ...typeScale.bodySmall }}>
                Status: <Body style={{ ...typeScale.bodySmall, fontWeight: '800' }}>{health.data.status}</Body>
              </Body>
            </Row>
            <Row style={{ gap: space(10) }}>
              <Globe color={health.data.searchConfigured ? c.ok : c.warn} size={tokens.size.icon} />
              <Body style={{ flex: 1, ...typeScale.bodySmall }}>
                {providerEntries.length
                  ? `${providersConfigured} of ${providerEntries.length} evidence providers configured`
                  : health.data.searchConfigured
                    ? 'Evidence search configured'
                    : 'No evidence providers configured — verdicts will be Unverified'}
              </Body>
            </Row>
            <Row style={{ gap: space(10) }}>
              <Cpu color={health.data.modelAvailable ? c.ok : c.warn} size={tokens.size.icon} />
              <Body style={{ flex: 1, ...typeScale.bodySmall }}>
                {health.data.modelAvailable
                  ? 'Writing-style model available'
                  : 'Writing-style model unavailable (evidence verdicts still work)'}
              </Body>
            </Row>
          </View>
        )}
      </SectionCard>

      {/* Quick verify */}
      <SectionCard title="Verify a claim" subtitle="Paste a claim, headline or message you received.">
        <TextInput
          value={quickClaim}
          onChangeText={setQuickClaim}
          multiline
          maxLength={appConfig.limits.claim}
          placeholder="e.g. The government has announced free electricity for all households from next month."
          placeholderTextColor={c.muted}
          accessibilityLabel="Claim to verify"
          style={{
            minHeight: tokens.touch * 1.6,
            borderWidth: tokens.border.thin,
            borderColor: c.line,
            borderRadius: tokens.radius.md,
            padding: tokens.spacing.regular,
            fontSize: tokens.type.body,
            lineHeight: tokens.lineHeight.body,
            color: c.text,
            backgroundColor: c.surfaceMuted,
            textAlignVertical: 'top',
          }}
        />
        <Btn
          title="Verify Now"
          iconNode={<ScanSearch color={c.onPrimary} size={tokens.size.icon} />}
          disabled={!quickClaim.trim()}
          onPress={() => {
            openScannerWith(quickClaim.trim());
            setQuickClaim('');
          }}
        />
        <Btn
          title="Open scanner (text, URL or file)"
          variant="secondary"
          onPress={() => navigation.navigate('Scanner')}
        />
        <Btn
          title="Explore: heatmap, topics, saved & more"
          variant="secondary"
          onPress={() => rootNavigation.navigate('Explore')}
        />
      </SectionCard>

      {/* Stats — real verdicts only */}
      <SectionCard
        title="Your reports"
        subtitle={
          legacyCount
            ? `Demo records excluded. ${legacyCount} legacy record${legacyCount === 1 ? '' : 's'} counted under Likely Real / Likely False.`
            : 'Demo records are excluded from these counts.'
        }>
        <StatGrid>
          <StatTile
            label="Likely Real"
            color={verdictColor(c, 'Likely Real')}
            value={countVerdict('Likely Real', 'Verified')}
          />
          <StatTile
            label="Likely False"
            color={verdictColor(c, 'Likely False')}
            value={countVerdict('Likely False', 'Misleading')}
          />
          <StatTile
            label="Unverified"
            color={verdictColor(c, 'Unverified')}
            value={countVerdict('Unverified')}
            hint="Insufficient or conflicting evidence"
          />
          <StatTile
            label="Saved"
            color={c.pri}
            value={bookmarkIds.length}
            iconNode={<Bookmark color={c.pri} size={tokens.size.icon} />}
            onPress={() => navigation.navigate('History')}
          />
        </StatGrid>
      </SectionCard>

      {/* Recent checks */}
      <SectionCard
        title="Recent checks"
        action={
          items.length > RECENT_LIMIT ? (
            <Pressable
              onPress={() => navigation.navigate('History')}
              accessibilityRole="button"
              accessibilityLabel="See all history"
              hitSlop={8}
              style={({ pressed }) => ({
                minHeight: 36,
                justifyContent: 'center',
                opacity: pressed ? tokens.opacity.pressed : 1,
              })}>
              <Body style={{ ...typeScale.buttonSmall, color: c.pri }}>See all</Body>
            </Pressable>
          ) : null
        }>
        {recent.length === 0 ? (
          <EmptyState
            title="No checks yet"
            message="Verify a claim and it will appear here with its evidence report."
            iconNode={<HistoryIcon color={c.muted} size={26} />}
            actionTitle="Verify your first claim"
            onAction={() => navigation.navigate('Scanner')}
          />
        ) : (
          recent.map((item, i) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Open report: ${item.text}`}
              onPress={() => rootNavigation.navigate('ScanResult', { resultId: item.id })}
              style={({ pressed }) => ({
                gap: space(6),
                minHeight: tokens.touch,
                paddingVertical: space(10),
                borderBottomWidth: i === recent.length - 1 ? 0 : 1,
                borderBottomColor: c.line,
                opacity: pressed ? tokens.opacity.pressed : 1,
              })}>
              <Row style={{ gap: space(8) }}>
                <Body numberOfLines={2} style={{ flex: 1, ...typeScale.bodySmall, fontWeight: '600' }}>
                  {item.attachment?.name ?? item.text}
                </Body>
                <ChevronRight color={c.muted} size={tokens.size.icon} />
              </Row>
              <Row style={{ gap: space(8), flexWrap: 'wrap' }}>
                {item.status === 'demo' ? (
                  <Chip label="Demo record — not verified" color={c.warn} iconNode={<TriangleAlert color={c.warn} size={13} />} />
                ) : (
                  <VerdictBadge verdict={item.verdict} />
                )}
                <Body muted style={typeScale.caption}>
                  {relativeTime(item.ts)}
                  {item.category && item.category !== 'All' ? ` · ${item.category}` : ''}
                </Body>
              </Row>
            </Pressable>
          ))
        )}
      </SectionCard>

      {/* Top headlines */}
      <SectionCard
        title="Top headlines"
        subtitle="Live headlines from the backend news feed. Tap one to verify it — a headline alone never decides a verdict."
        action={<Newspaper color={c.muted} size={tokens.size.icon} />}>
        {headlines.loading ? (
          <SkeletonRows rows={4} />
        ) : headlines.error ? (
          <View style={{ gap: space(10) }}>
            <Banner
              tone="warning"
              title="Headlines unavailable"
              message={`${headlines.error} Headlines come from the backend, so they need the same connection as verification.`}
              actionTitle="Retry"
              onAction={() => void headlines.refresh()}
            />
          </View>
        ) : !headlines.data?.length ? (
          <EmptyState
            title="No headlines right now"
            message="The backend returned no headlines. This does not mean there is no news — try refreshing."
            iconNode={<Newspaper color={c.muted} size={26} />}
            actionTitle="Refresh headlines"
            onAction={() => void headlines.refresh()}
          />
        ) : (
          <View>
            {headlines.data.slice(0, HEADLINE_LIMIT).map((h, i, arr) => (
              <HeadlineItem
                key={`${h.url || h.title}-${i}`}
                headline={h}
                last={i === arr.length - 1}
                onPress={() => openScannerWith(h.title)}
              />
            ))}
          </View>
        )}
        <Btn
          title="See all headlines"
          variant="secondary"
          onPress={() => rootNavigation.navigate('Trending')}
        />
      </SectionCard>

      {/* Category shortcuts — set the scanner category, then open it. */}
      <SectionCard
        title="Start with a category"
        subtitle="Categories organise your reports; they do not affect the verdict.">
        <PillRow>
          {appConfig.categories.map(v => (
            <Pill
              key={v}
              label={v}
              selected={category === v}
              onPress={() => {
                dispatch(setHomeCategory(v));
                dispatch(setCategory(v));
                navigation.navigate('Scanner');
              }}
            />
          ))}
        </PillRow>
        <Row style={{ gap: space(8) }}>
          <Activity color={c.muted} size={tokens.size.iconSmall} />
          <Body muted style={{ flex: 1, ...typeScale.caption }}>
            Verdicts come from retrieved evidence. The ML model only reports a writing-style
            signal, shown separately in each report.
          </Body>
        </Row>
      </SectionCard>
    </Screen>
  );
}
