import React, { useCallback, useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Newspaper, RefreshCw, Search, TrendingUp } from 'lucide-react-native';
import {
  Banner,
  Body,
  Btn,
  Card,
  EmptyState,
  Eyebrow,
  H1,
  Row,
  Screen,
  SkeletonRows,
} from '../../components/common/ui';
import { HeadlineItem, SectionCard, useHeadlines } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';

/**
 * Top headlines from the backend (GET /news/top-headlines, keyless Google
 * News RSS for the configured locale). Headlines are unverified leads:
 * tapping one opens the Scanner with the headline prefilled for a real
 * evidence verification. Works standalone — it is not currently a tab, so
 * navigation goes through the root 'App' tab navigator to reach Scanner.
 */
export default function TrendingScreen() {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  const headlines = useHeadlines();
  const [query, setQuery] = useState('');

  const verifyHeadline = useCallback(
    (title: string) => {
      navigation.navigate('App', {
        screen: 'Scanner',
        params: { claim: title, requestId: Date.now() },
      });
    },
    [navigation],
  );

  const visible = useMemo(() => {
    const all = headlines.data ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      h =>
        h.title.toLowerCase().includes(q) ||
        (h.publisher ?? '').toLowerCase().includes(q),
    );
  }, [headlines.data, query]);

  return (
    <Screen refreshing={headlines.refreshing} onRefresh={() => void headlines.refresh()}>
      <View style={{ gap: space(4) }}>
        <Row style={{ gap: space(6) }}>
          <TrendingUp color={c.pri} size={tokens.size.iconSmall} />
          <Eyebrow>Top headlines</Eyebrow>
        </Row>
        <H1>Misinformation Radar</H1>
        <Body muted>
          Live headlines from the backend news feed. They are unverified leads, not verdicts —
          tap any headline to check it against retrieved evidence.
        </Body>
      </View>

      <Banner
        tone="info"
        title="Headline-only feed"
        message="This feed provides headline, source and time only. A headline alone never decides a verdict; verification searches for full evidence."
      />

      {!headlines.loading && !headlines.error && (headlines.data?.length ?? 0) > 0 ? (
        <Row
          style={{
            gap: space(8),
            minHeight: tokens.touch,
            paddingHorizontal: space(12),
            borderRadius: tokens.radius.md,
            borderWidth: tokens.border.thin,
            borderColor: c.line,
            backgroundColor: c.surf,
          }}>
          <Search color={c.muted} size={tokens.size.icon} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Filter headlines or sources"
            placeholderTextColor={c.muted}
            accessibilityLabel="Filter headlines"
            returnKeyType="search"
            style={{ flex: 1, minHeight: tokens.touch, color: c.text, fontSize: tokens.type.body }}
          />
        </Row>
      ) : null}

      <SectionCard
        title="Latest headlines"
        subtitle={
          headlines.data?.length
            ? `${visible.length} of ${headlines.data.length} shown · pull down to refresh`
            : 'Pull down to refresh'
        }
        action={<Newspaper color={c.muted} size={tokens.size.icon} />}>
        {headlines.loading ? (
          <SkeletonRows rows={6} />
        ) : headlines.error ? (
          <View style={{ gap: space(12) }}>
            <Banner
              tone="error"
              title="Headlines unavailable"
              message={`${headlines.error} Headlines come from the VeriCheck backend, so check it is running and the backend URL in Settings is correct.`}
              actionTitle="Retry"
              onAction={() => void headlines.refresh()}
            />
            <Body muted style={typeScale.caption}>
              No headlines are shown rather than stale or invented ones.
            </Body>
          </View>
        ) : visible.length === 0 ? (
          <EmptyState
            title={query ? 'No headlines match your filter' : 'No headlines right now'}
            message={
              query
                ? `Nothing matches “${query}”. Clear the filter or refresh the feed.`
                : 'The backend returned no headlines. This does not mean there is no news — try refreshing.'
            }
            iconNode={<Newspaper color={c.muted} size={26} />}
            actionTitle={query ? 'Clear filter' : 'Refresh headlines'}
            onAction={query ? () => setQuery('') : () => void headlines.refresh()}
          />
        ) : (
          <View>
            {visible.map((h, i) => (
              <HeadlineItem
                key={`${h.url || h.title}-${i}`}
                headline={h}
                last={i === visible.length - 1}
                onPress={() => verifyHeadline(h.title)}
              />
            ))}
          </View>
        )}
      </SectionCard>

      {!headlines.loading ? (
        <Btn
          title="Refresh headlines"
          variant="secondary"
          loading={headlines.refreshing}
          iconNode={<RefreshCw color={c.text} size={tokens.size.icon} />}
          onPress={() => void headlines.refresh()}
        />
      ) : null}

      <Card style={{ gap: space(6) }}>
        <Body style={typeScale.bodyStrong}>How to read this feed</Body>
        <Body muted style={typeScale.bodySmall}>
          A headline appearing here says nothing about whether it is true. Open it in the
          Scanner to extract its claims, search supporting and contradicting evidence, and get
          a Likely Real, Likely False or Unverified verdict with sources.
        </Body>
      </Card>
    </Screen>
  );
}
