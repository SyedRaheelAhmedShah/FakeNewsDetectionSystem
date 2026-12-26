import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronRight, Newspaper } from 'lucide-react-native';
import { Banner, Body, Card, Eyebrow, Row } from './ui';
import { space, tokens, typeScale, tint, useTheme } from '../../theme';
import { useT } from '../../hooks/useT';
import { getHealth, getTopHeadlines } from '../../services/backend';
import type { HeadlineUI, HealthUI } from '../../types';

/**
 * Section-level building blocks shared by Home / Scanner / Result / History /
 * Trending. Original exports (SectionCard, Notice, StatTile, StatGrid) keep
 * their signatures; the rest is additive.
 */

/* ------------------------------ Formatting ------------------------------ */

/** "just now" / "5m ago" / "3h ago" / "2d ago" / absolute date. */
export function relativeTime(value: number | string | null | undefined): string {
  if (value == null) return '';
  const ts = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ts)) return typeof value === 'string' ? value : '';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function formatDateTime(value: number | string | null | undefined): string {
  if (value == null) return '';
  const ts = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(ts) ? new Date(ts).toLocaleString() : String(value);
}

/**
 * Honest percentage formatting: null/undefined/non-finite render as null
 * (callers show "unavailable"), never as 0% or a fabricated number.
 * Accepts 0–1 probabilities; values > 1 are treated as already-percent.
 */
export function formatPercent(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  const pct = value <= 1 ? value * 100 : value;
  return `${Math.round(Math.max(0, Math.min(100, pct)))}%`;
}

/** 0–1 score as a plain decimal ("0.83"); null when unavailable. */
export function formatScore(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value.toFixed(2);
}

export function formatDurationMs(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms)) return null;
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** "known_news_or_institution" -> "Known news or institution". */
export function humanize(value: string | null | undefined): string {
  if (!value) return '';
  const s = value.replace(/[_-]+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

export function errorMessage(e: unknown, fallback = 'Something went wrong. Please retry.'): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === 'string' && e) return e;
  return fallback;
}

/* --------------------------- Backend data hooks -------------------------- */
/* Worker A owns services/backend.ts; these hooks code defensively around its
 * documented contract (getHealth -> HealthUI, getTopHeadlines -> HeadlineUI[])
 * and tolerate wrapper objects / snake_case fields if the shape drifts. */

function normalizeHeadlines(raw: unknown): HeadlineUI[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as any)?.headlines)
      ? (raw as any).headlines
      : Array.isArray((raw as any)?.items)
        ? (raw as any).items
        : Array.isArray((raw as any)?.results)
          ? (raw as any).results
          : [];
  return list
    .map((h: any) => ({
      title: String(h?.title ?? h?.headline ?? '').trim(),
      url: String(h?.url ?? h?.link ?? ''),
      publisher: h?.publisher ?? h?.source ?? h?.domain ?? null,
      publishedAt: h?.publishedAt ?? h?.published_at ?? h?.published ?? null,
    }))
    .filter(h => h.title.length > 0);
}

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

function useBackendResource<T>(load: () => Promise<T>, enabled = true): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const loadRef = useRef(load);
  loadRef.current = load;

  const run = useCallback(async (isRefresh: boolean) => {
    if (isRefresh) setRefreshing(true);
    try {
      const result = await loadRef.current();
      if (!mounted.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (!mounted.current) return;
      setError(errorMessage(e, 'Backend unreachable.'));
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (enabled) void run(false);
    else setLoading(false);
    return () => {
      mounted.current = false;
    };
  }, [run, enabled]);

  const refresh = useCallback(() => run(true), [run]);
  return { data, loading, refreshing, error, refresh };
}

export function useHealth(enabled = true): AsyncState<HealthUI> {
  return useBackendResource<HealthUI>(async () => {
    if (typeof getHealth !== 'function') throw new Error('Backend service is not connected yet.');
    const raw: any = await getHealth();
    return {
      status: String(raw?.status ?? 'unknown'),
      modelAvailable: !!(raw?.modelAvailable ?? raw?.model_available),
      searchConfigured: !!(raw?.searchConfigured ?? raw?.search_configured),
      providers: (raw?.providers ?? {}) as Record<string, boolean>,
      raw: (raw?.raw ?? raw ?? {}) as Record<string, unknown>,
    };
  }, enabled);
}

export function useHeadlines(): AsyncState<HeadlineUI[]> {
  return useBackendResource<HeadlineUI[]>(async () => {
    if (typeof getTopHeadlines !== 'function') {
      throw new Error('Backend service is not connected yet.');
    }
    return normalizeHeadlines(await getTopHeadlines());
  });
}

/* -------------------------------- Sections ------------------------------- */

export function SectionCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card style={{ gap: tokens.spacing.regular }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: space(2) }}>
          <Body style={{ ...typeScale.h3, fontSize: tokens.type.subtitle }}>{title}</Body>
          {subtitle ? (
            <Body muted style={typeScale.caption}>
              {subtitle}
            </Body>
          ) : null}
        </View>
        {action}
      </Row>
      {children}
    </Card>
  );
}

export function SectionHeader({
  title,
  actionTitle,
  onAction,
}: {
  title: string;
  actionTitle?: string;
  onAction?: () => void;
}) {
  const { c } = useTheme();
  const t = useT();
  return (
    <Row style={{ justifyContent: 'space-between', paddingHorizontal: space(2) }}>
      <Eyebrow>{title}</Eyebrow>
      {actionTitle && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={t(actionTitle)}
          hitSlop={8}
          style={({ pressed }) => ({
            minHeight: 36,
            justifyContent: 'center',
            opacity: pressed ? tokens.opacity.pressed : 1,
          })}>
          <Body style={{ ...typeScale.buttonSmall, color: c.pri }}>{actionTitle}</Body>
        </Pressable>
      ) : null}
    </Row>
  );
}

/** Inline message; errors are announced to screen readers. */
export function Notice({
  message,
  tone = 'info',
}: {
  message: string;
  tone?: 'info' | 'warning' | 'error';
}) {
  return <Banner tone={tone} message={message} />;
}

export function StatTile({
  label,
  value,
  color,
  hint,
  iconNode,
  onPress,
}: {
  label: string;
  value: number | string;
  color: string;
  hint?: string;
  iconNode?: React.ReactNode;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body
          style={{
            color,
            fontSize: tokens.type.title,
            lineHeight: tokens.lineHeight.title,
            fontWeight: '800',
          }}>
          {value}
        </Body>
        {iconNode}
      </Row>
      <Body style={{ ...typeScale.caption, fontWeight: '700' }}>{label}</Body>
      {hint ? (
        <Body muted style={{ fontSize: 11, lineHeight: 15 }}>
          {hint}
        </Body>
      ) : null}
    </>
  );
  const style = {
    flexGrow: 1,
    flexBasis: '45%' as const,
    gap: space(2),
    backgroundColor: tint(color, '14'),
    borderWidth: tokens.border.thin,
    borderColor: tint(color, '33'),
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.regular,
  };
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={`${label}: ${value}`} style={style}>
        {inner}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [style, { minHeight: tokens.touch, opacity: pressed ? tokens.opacity.pressed : 1 }]}>
      {inner}
    </Pressable>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <Row style={{ flexWrap: 'wrap', gap: tokens.spacing.sm, alignItems: 'stretch' }}>{children}</Row>;
}

/* ------------------------------- Headlines ------------------------------- */

/**
 * One top-headline row. Headlines are headline-only evidence leads: tapping
 * sends the headline text to the Scanner for a real verification; the row
 * itself never implies a verdict.
 */
export function HeadlineItem({
  headline,
  onPress,
  last,
}: {
  headline: HeadlineUI;
  onPress: () => void;
  last?: boolean;
}) {
  const { c } = useTheme();
  const meta = [headline.publisher, relativeTime(headline.publishedAt)].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Verify headline: ${headline.title}`}
      accessibilityHint="Opens the scanner with this headline prefilled"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(12),
        minHeight: tokens.touch,
        paddingVertical: space(10),
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.line,
        opacity: pressed ? tokens.opacity.pressed : 1,
      })}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: tokens.radius.sm + 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.primarySoft,
        }}>
        <Newspaper color={c.pri} size={tokens.size.icon} />
      </View>
      <View style={{ flex: 1, gap: space(2) }}>
        <Body numberOfLines={2} style={{ ...typeScale.bodySmall, fontWeight: '600' }}>
          {headline.title}
        </Body>
        {meta ? (
          <Body muted numberOfLines={1} style={typeScale.caption}>
            {meta}
          </Body>
        ) : null}
      </View>
      <ChevronRight color={c.muted} size={tokens.size.icon} />
    </Pressable>
  );
}
