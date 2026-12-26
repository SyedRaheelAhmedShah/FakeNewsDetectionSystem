/**
 * Explore hub — one honest map of every VeriCheck feature beyond the core
 * verify flow. Each card carries a status chip so nothing is oversold:
 *  - "Works now"       — runs today, on-device or against the live backend.
 *  - "Backend pending" — UI + contract are ready; data arrives with the
 *                        backend phase (the screen itself says so).
 *  - "Native setup"    — needs a native module / OS integration + rebuild
 *                        in the React Native CLI project.
 * Counts shown here come only from this device's saved reports.
 */
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  BellRing, BookmarkCheck, ChevronRight, Compass, Flame, Globe,
  History as HistoryIcon, MessageCircle, Mic, Newspaper, ScanSearch,
  Share2, Tags, TrendingUp, Waypoints,
} from 'lucide-react-native';
import {
  Body, Card, Chip, H1, H2, Row, Screen,
} from '../../components/common/ui';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';

type Status = 'Works now' | 'Backend pending' | 'Native setup';

interface FeatureCard {
  key: string;
  title: string;
  status: Status;
  Icon: typeof Compass;
  onPress: () => void;
}

export default function ExploreScreen() {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const items = useAppSelector(s => s.history.items);
  const bookmarkIds = useAppSelector(s => s.history.bookmarkIds);
  const followedReportIds = useAppSelector(s => s.settings.followedReportIds);

  const latest = items[0];

  // Most frequent evidence domain across saved reports — the natural first
  // source profile to open. Null when no report carries evidence yet.
  const topDomain = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const ev of item.report?.evidence ?? []) {
        if (ev.domain) counts.set(ev.domain, (counts.get(ev.domain) ?? 0) + 1);
      }
    }
    let best: string | null = null;
    let bestCount = 0;
    for (const [domain, count] of counts) {
      if (count > bestCount) {
        best = domain;
        bestCount = count;
      }
    }
    return best;
  }, [items]);

  const statusColor = (status: Status) =>
    status === 'Works now' ? c.ok : status === 'Backend pending' ? c.warn : c.info;

  const features: FeatureCard[] = [
    {
      key: 'timeline',
      title: 'Claim timeline',
      status: 'Works now',
      Icon: Waypoints,
      onPress: () =>
        latest
          ? nav.navigate('Timeline', { resultId: latest.id })
          : nav.navigate('Scanner'),
    },
    {
      key: 'source-profile',
      title: 'Source profiles',
      status: 'Works now',
      Icon: Newspaper,
      onPress: () =>
        topDomain
          ? nav.navigate('SourceProfile', { domain: topDomain })
          : nav.navigate('Sources'),
    },
    {
      key: 'topics',
      title: 'Follow topics & areas',
      status: 'Works now',
      Icon: Tags,
      onPress: () => nav.navigate('Topics'),
    },
    {
      key: 'alerts',
      title: 'Alerts inbox',
      status: 'Backend pending',
      Icon: BellRing,
      onPress: () => nav.navigate('Alerts'),
    },
    {
      key: 'saved',
      title: 'Saved reports',
      status: 'Works now',
      Icon: BookmarkCheck,
      onPress: () => nav.navigate('Saved'),
    },
    {
      key: 'heatmap',
      title: 'Misinformation heatmap',
      status: 'Backend pending',
      Icon: Flame,
      onPress: () => nav.navigate('Heatmap'),
    },
    {
      key: 'share-intake',
      title: 'Verify shared content',
      status: 'Native setup',
      Icon: Share2,
      onPress: () => nav.navigate('ShareIntake'),
    },
    {
      key: 'voice',
      title: 'Voice input & read-aloud',
      status: 'Native setup',
      Icon: Mic,
      onPress: () => nav.navigate('ShareIntake'),
    },
    {
      key: 'discuss',
      title: 'Discuss a report',
      status: 'Works now',
      Icon: MessageCircle,
      onPress: () =>
        latest
          ? nav.navigate('ResultChat', { resultId: latest.id })
          : nav.navigate('Saved'),
    },
    {
      key: 'scanner',
      title: 'Verify a claim',
      status: 'Works now',
      Icon: ScanSearch,
      onPress: () => nav.navigate('Scanner'),
    },
    {
      key: 'sources',
      title: 'Evidence sources',
      status: 'Works now',
      Icon: Globe,
      onPress: () => nav.navigate('Sources'),
    },
    {
      key: 'trending',
      title: 'Trending claims',
      status: 'Works now',
      Icon: TrendingUp,
      onPress: () => nav.navigate('Trending'),
    },
  ];

  const renderCard = (feature: FeatureCard) => (
    <View key={feature.key} style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Card
        onPress={feature.onPress}
        accessibilityLabel={`${feature.title}. Status: ${feature.status}.`}
        style={{ flex: 1, gap: space(10), minHeight: 168 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: tokens.radius.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.primarySoft,
            }}>
            <feature.Icon color={c.pri} size={tokens.size.iconLarge} />
          </View>
          <ChevronRight color={c.muted} size={tokens.size.icon} />
        </Row>
        <Body style={typeScale.h3}>{feature.title}</Body>
        <Chip label={feature.status} color={statusColor(feature.status)} />
      </Card>
    </View>
  );

  return (
    <Screen>
      <View style={{ gap: space(6) }}>
        <H1>More ways to check</H1>
      </View>

      <Card animate={false} style={{ gap: space(8) }}>
        <Row style={{ gap: space(10) }}>
          <HistoryIcon color={c.pri} size={tokens.size.icon} />
          <H2 style={typeScale.h3}>On this device</H2>
        </Row>
        <Body muted style={typeScale.bodySmall}>
          {`${items.length} reports · ${bookmarkIds.length} bookmarked · ${followedReportIds.length} followed`}
        </Body>
      </Card>

      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(12) }}
        accessibilityLabel="Explore features">
        {features.map(renderCard)}
      </View>

    </Screen>
  );
}
