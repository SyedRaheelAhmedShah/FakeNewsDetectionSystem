import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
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
  H1,
  Row,
  Screen,
  Skeleton,
  SkeletonRows,
  VerdictBadge,
} from '../../components/common/ui';
import {
  HeadlineItem,
  SectionCard,
  StatGrid,
  StatTile,
  relativeTime,
  useHeadlines,
  useHealth,
} from '../../components/common/sections';
import { ServerStatusDot } from '../../components/common/ServerStatusDot';
import NotificationBell from '../../components/common/NotificationBell';
import AdminDashboard from './AdminDashboard';
import { appConfig } from '../../config/app';
import { getApiBaseUrl } from '../../config';
import { space, tokens, typeScale, useTheme, verdictColor } from '../../theme';
import { useAppSelector } from '../../store/hooks';
import type { Verdict } from '../../types';

const RECENT_LIMIT = 3;
const HEADLINE_LIMIT = 5;

export default function HomeScreen({
  navigation,
}: BottomTabScreenProps<MainTabParamList, 'Home'>) {
  const { c } = useTheme();
  const rootNavigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const items = useAppSelector(s => s.history.items);
  const bookmarkIds = useAppSelector(s => s.history.bookmarkIds);
  const [quickClaim, setQuickClaim] = useState('');
  const adminOverviewRefresh = useRef<(() => Promise<void>) | null>(null);

  const isAdmin = useAppSelector(s => s.auth.user?.role === 'admin');

  // Small server status dot on the far right of the Home top bar.
  // Guest/User only; Admin keeps the full Backend status card below.
  // This hook always runs. Only the header content changes by role,
  // so switching guest/user/admin never changes the hooks order.
  useLayoutEffect(() => {
    navigation.setOptions?.({
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <NotificationBell />
          {isAdmin ? null : <ServerStatusDot />}
        </View>
      ),
    });
  }, [navigation, isAdmin]);

  // Server status is for Admin only. Guest and User just check news.
  const health = useHealth(isAdmin);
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
      if (isAdmin) void healthRefresh();
    }, [healthRefresh, isAdmin]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        isAdmin ? health.refresh() : Promise.resolve(),
        headlines.refresh(),
        isAdmin && adminOverviewRefresh.current
          ? adminOverviewRefresh.current()
          : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [health.refresh, headlines.refresh, isAdmin]);

  const recent = useMemo(
    () => [...items].sort((a, b) => b.ts - a.ts).slice(0, RECENT_LIMIT),
    [items],
  );
  // Demo records are excluded so they never count as real verdicts.
  const real = useMemo(() => items.filter(i => i.status !== 'demo'), [items]);
  const countVerdict = (v: Verdict, legacy?: Verdict) =>
    real.filter(i => i.verdict === v || (legacy != null && i.verdict === legacy)).length;

  const openScannerWith = useCallback(
    (claim: string) => {
      navigation.navigate('Scanner', { claim, requestId: Date.now() });
    },
    [navigation],
  );

  const providers = health.data?.providers ?? {};
  const providerEntries = Object.entries(providers);
  const providersConfigured = providerEntries.filter(([, on]) => on).length;

  // Card order: Admin keeps the old order. Guest/User see Your reports
  // first, then Verify a claim below it.
  const verifyCard = (
      <SectionCard title="Verify a claim">
        <TextInput
          value={quickClaim}
          onChangeText={setQuickClaim}
          multiline
          maxLength={appConfig.limits.claim}
          placeholder="Paste claim here"
          placeholderTextColor={c.muted}
          accessibilityLabel="Claim to verify"
          contextMenuHidden={false}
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
        {isAdmin ? (
          <Btn
            title="Explore: heatmap, topics, saved & more"
            variant="secondary"
            onPress={() => rootNavigation.navigate('Explore')}
          />
        ) : null}
      </SectionCard>
  );

  const reportsCard = (
      <SectionCard
        title="Your reports"
        action={
          isAdmin ? null : (
            <Pressable
              onPress={() => rootNavigation.navigate('Explore')}
              accessibilityRole="button"
              accessibilityLabel="Explore"
              hitSlop={8}
              style={({ pressed }) => ({
                minHeight: 36,
                justifyContent: 'center',
                opacity: pressed ? tokens.opacity.pressed : 1,
              })}>
              <Body style={{ ...typeScale.buttonSmall, color: c.pri }}>Explore</Body>
            </Pressable>
          )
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
            hint="Not enough evidence"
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
  );

  return (
    <Screen refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <View style={{ gap: space(4) }}>
        <H1>VeriCheck</H1>
      </View>

      {/* Admin Dashboard: Admin only, clearly different from User GUI */}
      {isAdmin ? (
        <AdminDashboard
          onRegisterRefresh={refresh => {
            adminOverviewRefresh.current = refresh;
          }}
        />
      ) : null}

      {/* Backend status: Admin only */}
      {isAdmin ? (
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
                'Could not reach the VeriCheck backend. Start FastAPI (uvicorn vericheck.api.app:app --host 0.0.0.0 --port 8000), check the backend URL in Settings, then retry. Android emulator: http://10.0.2.2:8000.'
              }
              actionTitle="Retry connection"
              onAction={() => void health.refresh()}
            />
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
      ) : null}

      {isAdmin ? (
        <>
          {verifyCard}
          {reportsCard}
        </>
      ) : (
        <>
          {reportsCard}
          {verifyCard}
        </>
      )}

      {/* Recent checks */}
      <SectionCard
        title="Recent checks"
        action={
          <Row style={{ gap: space(14) }}>
            {!isAdmin ? (
              <Pressable
                onPress={() => rootNavigation.navigate('Trending')}
                accessibilityRole="button"
                accessibilityLabel="Explore all recent news"
                hitSlop={8}
                style={({ pressed }) => ({
                  minHeight: 36,
                  justifyContent: 'center',
                  opacity: pressed ? tokens.opacity.pressed : 1,
                })}>
                <Body style={{ ...typeScale.buttonSmall, color: c.pri }}>Explore</Body>
              </Pressable>
            ) : null}
            {items.length > RECENT_LIMIT ? (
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
            ) : null}
          </Row>
        }>
        {recent.length === 0 ? (
          <EmptyState
            title="No checks yet"
            message="Check news and it will appear here."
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
        action={<Newspaper color={c.muted} size={tokens.size.icon} />}>
        {headlines.loading ? (
          <SkeletonRows rows={4} />
        ) : headlines.error ? (
          <View style={{ gap: space(10) }}>
            <Banner
              tone="warning"
              title="Headlines unavailable"
              message="Please check your internet and try again."
              actionTitle="Retry"
              onAction={() => void headlines.refresh()}
            />
          </View>
        ) : !headlines.data?.length ? (
          <EmptyState
            title="No headlines right now"
            message="No headlines right now. Try refreshing."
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

    </Screen>
  );
}
