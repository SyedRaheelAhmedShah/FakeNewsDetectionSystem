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
  Body, Card, Chip, Eyebrow, H1, H2, Row, Screen,
} from '../../components/common/ui';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppSelector } from '../../store/hooks';

type Status = 'Works now' | 'Backend pending' | 'Native setup';

interface FeatureCard {
  key: string;
  title: string;
  subtitle: string;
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
      subtitle: latest
        ? 'How your latest checked claim unfolded, event by event.'
        : 'Verify a claim first — its timeline is built from the report.',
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
      subtitle: topDomain
        ? `Credibility profile for ${topDomain}, from your saved reports.`
        : 'See how credible each source has been across your reports.',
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
      subtitle: 'Follow subjects or places you care about. Saved on this device today.',
      status: 'Works now',
      Icon: Tags,
      onPress: () => nav.navigate('Topics'),
    },
    {
      key: 'alerts',
      title: 'Alerts inbox',
      subtitle: 'New checks and updates for what you follow, once the backend sends them.',
      status: 'Backend pending',
      Icon: BellRing,
      onPress: () => nav.navigate('Alerts'),
    },
    {
      key: 'saved',
      title: 'Saved reports',
      subtitle:
        bookmarkIds.length > 0
          ? `${bookmarkIds.length} bookmarked · ${items.length} on this device. Works offline.`
          : 'Bookmarked and past reports, readable offline. Share or export any of them.',
      status: 'Works now',
      Icon: BookmarkCheck,
      onPress: () => nav.navigate('Saved'),
    },
    {
      key: 'heatmap',
      title: 'Misinformation heatmap',
      subtitle: 'Where checked false claims cluster near you — coarse areas only, never exact places.',
      status: 'Backend pending',
      Icon: Flame,
      onPress: () => nav.navigate('Heatmap'),
    },
    {
      key: 'share-intake',
      title: 'Verify shared content',
      subtitle: 'Paste a forwarded message or link to check it. Direct share-sheet entry needs native setup.',
      status: 'Native setup',
      Icon: Share2,
      onPress: () => nav.navigate('ShareIntake'),
    },
    {
      key: 'voice',
      title: 'Voice input & read-aloud',
      subtitle: 'Speak a claim or hear a verdict. Needs a native speech module and an app rebuild.',
      status: 'Native setup',
      Icon: Mic,
      onPress: () => nav.navigate('ShareIntake'),
    },
    {
      key: 'discuss',
      title: 'Discuss a report',
      subtitle:
        followedReportIds.length > 0
          ? `Ask about a verdict in your language. Following ${followedReportIds.length} report${followedReportIds.length === 1 ? '' : 's'}.`
          : 'Ask about a verdict in your language, or see nearby discussion.',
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
      subtitle: 'Check text, a URL, or a document against retrieved evidence.',
      status: 'Works now',
      Icon: ScanSearch,
      onPress: () => nav.navigate('Scanner'),
    },
    {
      key: 'sources',
      title: 'Evidence sources',
      subtitle: 'The providers and source types VeriCheck retrieves evidence from.',
      status: 'Works now',
      Icon: Globe,
      onPress: () => nav.navigate('Sources'),
    },
    {
      key: 'trending',
      title: 'Trending claims',
      subtitle: 'Headlines worth checking, ready to open in the Scanner.',
      status: 'Works now',
      Icon: TrendingUp,
      onPress: () => nav.navigate('Trending'),
    },
  ];

  const renderCard = (feature: FeatureCard) => (
    <View key={feature.key} style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Card
        onPress={feature.onPress}
        accessibilityLabel={`${feature.title}. ${feature.subtitle} Status: ${feature.status}.`}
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
        <Body muted style={{ ...typeScale.bodySmall, flex: 1 }}>
          {feature.subtitle}
        </Body>
        <Chip label={feature.status} color={statusColor(feature.status)} />
      </Card>
    </View>
  );

  return (
    <Screen>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Explore</Eyebrow>
        <H1>More ways to check</H1>
        <Body muted>
          Timelines, source profiles, topics, saved reports and more. Every
          card says plainly whether it works today, waits on the backend, or
          needs native setup — nothing here pretends to be live before it is.
        </Body>
      </View>

      <Card animate={false} style={{ gap: space(8) }}>
        <Row style={{ gap: space(10) }}>
          <HistoryIcon color={c.pri} size={tokens.size.icon} />
          <H2 style={typeScale.h3}>On this device</H2>
        </Row>
        <Body muted style={typeScale.bodySmall}>
          {items.length === 0
            ? 'No reports yet. Verify your first claim and the timeline, source profiles and saved reports fill in from real results.'
            : `${items.length} report${items.length === 1 ? '' : 's'} · ${bookmarkIds.length} bookmarked · ${followedReportIds.length} followed for discussion. Local features below read only this data.`}
        </Body>
      </Card>

      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(12) }}
        accessibilityLabel="Explore features">
        {features.map(renderCard)}
      </View>

      <Row style={{ justifyContent: 'center', gap: space(6), paddingHorizontal: space(8) }}>
        <Compass color={c.muted} size={14} />
        <Body muted style={{ ...typeScale.caption, flex: 1, textAlign: 'center' }}>
          Community and heatmap signals are context, never verdicts — reliable
          retrieved evidence always outweighs them, and insufficient evidence
          stays Unverified.
        </Body>
      </Row>
    </Screen>
  );
}
