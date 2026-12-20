import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bookmark, History as HistoryIcon, Search, Trash2, X } from 'lucide-react-native';
import type { RootParamList } from '../../navigation/types';
import {
  Banner,
  Body,
  Chip,
  EmptyState,
  Eyebrow,
  H1,
  IconButton,
  Pill,
  Row,
  VerdictBadge,
} from '../../components/common/ui';
import { errorMessage, relativeTime } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchReports, removeReport } from '../../services/reportDatabase';
import {
  HISTORY_FILTERS,
  clearHistory,
  deleteScan,
  setHistoryFilter,
  upsertScan,
  type HistoryFilter,
} from '../../store/slices/historySlice';
import { useResponsive } from '../../utils/responsive';
import type { Analysis } from '../../types';

/**
 * Report history: local records + backend history summaries, merged.
 * Pull-to-refresh (and first mount) syncs GET /history via
 * reportDatabase.fetchReports and upserts summaries into Redux — local-only
 * records (demo, legacy, full reports already loaded) are never wiped by a
 * sync, and a failed sync keeps local history visible with an honest banner.
 * Legacy 'Verified'/'Misleading' verdicts count under Likely Real/Likely
 * False respectively.
 */

const matchesFilter = (item: Analysis, filter: HistoryFilter, bookmarkIds: string[]) => {
  switch (filter) {
    case 'All':
      return true;
    case 'Saved':
      return bookmarkIds.includes(item.id);
    case 'Likely Real':
      return item.verdict === 'Likely Real' || item.verdict === 'Verified';
    case 'Likely False':
      return item.verdict === 'Likely False' || item.verdict === 'Misleading';
    case 'Unverified':
      return item.verdict === 'Unverified';
    default:
      return true;
  }
};

export default function HistoryScreen() {
  const { c } = useTheme();
  const { contentMaxWidth } = useResponsive();
  const nav = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const dispatch = useAppDispatch();
  const { items, bookmarkIds, filter } = useAppSelector(s => s.history);
  const messages = useAppSelector(s => s.chat.messages);
  const email = useAppSelector(s => s.auth.user?.email);

  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const syncedOnce = useRef(false);

  const sync = useCallback(
    async (manual: boolean) => {
      if (manual) setRefreshing(true);
      try {
        const remote = await fetchReports(email);
        if (!Array.isArray(remote)) throw new Error('Backend returned invalid history.');
        const localById = new Map(itemsRef.current.map(i => [i.id, i]));
        for (const summary of remote) {
          const local = localById.get(summary.id);
          // Never downgrade a full report (or richer local record) to a summary.
          if (local?.report) continue;
          dispatch(upsertScan(summary));
        }
        setSyncError(null);
      } catch (e) {
        setSyncError(
          `Could not sync backend history: ${errorMessage(e)} Showing reports stored on this device.`,
        );
      } finally {
        if (manual) setRefreshing(false);
      }
    },
    [dispatch, email],
  );

  useEffect(() => {
    if (syncedOnce.current) return;
    syncedOnce.current = true;
    void sync(false);
  }, [sync]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...items]
      .sort((a, b) => b.ts - a.ts)
      .filter(i => matchesFilter(i, filter, bookmarkIds))
      .filter(i => {
        if (!q) return true;
        const haystack = [
          i.text,
          i.attachment?.name ?? '',
          i.verdict,
          i.category ?? '',
          ...messages
            .filter(m => m.conversationId === i.id || m.resultId === i.id)
            .map(m => m.text),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [items, bookmarkIds, filter, query, messages]);

  const counts = useMemo(() => {
    const map = {} as Record<HistoryFilter, number>;
    for (const f of HISTORY_FILTERS) {
      map[f] = items.filter(i => matchesFilter(i, f, bookmarkIds)).length;
    }
    return map;
  }, [items, bookmarkIds]);

  const removeOne = useCallback(
    async (item: Analysis) => {
      setDeletingId(item.id);
      try {
        // Demo/local-only records never reached the backend; removeReport
        // treats a backend 404 as already-deleted for the rest.
        if (item.status !== 'demo') await removeReport(item.id);
        dispatch(deleteScan(item.id));
      } catch (e) {
        Alert.alert(
          'Delete failed',
          `${errorMessage(e)} The report is still on the backend. Delete it from this device only?`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete locally',
              style: 'destructive',
              onPress: () => dispatch(deleteScan(item.id)),
            },
          ],
        );
      } finally {
        setDeletingId(null);
      }
    },
    [dispatch],
  );

  const confirmDelete = useCallback(
    (item: Analysis) =>
      Alert.alert(
        'Delete this report?',
        'It will be deleted from the backend and this device. Related discussions will also be deleted.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: () => void removeOne(item) },
        ],
      ),
    [removeOne],
  );

  const clearAll = useCallback(async () => {
    try {
      await removeReport();
      dispatch(clearHistory());
    } catch (e) {
      Alert.alert(
        'Clear failed',
        `${errorMessage(e)} Clear reports from this device only? They may reappear on the next sync.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Clear locally',
            style: 'destructive',
            onPress: () => dispatch(clearHistory()),
          },
        ],
      );
    }
  }, [dispatch]);

  const confirmClear = useCallback(
    () =>
      Alert.alert(
        'Clear all history?',
        'All reports will be deleted from the backend and this device. Related discussions will also be deleted.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Clear all', style: 'destructive', onPress: () => void clearAll() },
        ],
      ),
    [clearAll],
  );

  const header = (
    <View style={{ gap: space(12), paddingBottom: space(6) }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ gap: space(2) }}>
          <Eyebrow>Reports</Eyebrow>
          <H1>History</H1>
          <Body muted style={typeScale.caption}>
            {items.length} report{items.length === 1 ? '' : 's'} · {bookmarkIds.length} saved ·
            pull to sync with the backend
          </Body>
        </View>
        {items.length ? (
          <IconButton label="Clear all history" variant="soft" onPress={confirmClear}>
            <Trash2 color={c.bad} size={tokens.size.icon} />
          </IconButton>
        ) : null}
      </Row>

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
          placeholder="Search reports and conversations"
          placeholderTextColor={c.muted}
          accessibilityLabel="Search reports and conversations"
          returnKeyType="search"
          style={{ flex: 1, minHeight: tokens.touch, color: c.text, fontSize: tokens.type.body }}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={8}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? tokens.opacity.pressed : 1,
            })}>
            <X color={c.muted} size={tokens.size.icon} />
          </Pressable>
        ) : null}
      </Row>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space(8), paddingRight: space(4) }}>
        {HISTORY_FILTERS.map(f => (
          <Pill
            key={f}
            label={f}
            count={counts[f]}
            selected={filter === f}
            onPress={() => dispatch(setHistoryFilter(f))}
          />
        ))}
      </ScrollView>

      {syncError ? (
        <Banner
          tone="warning"
          title="Backend sync unavailable"
          message={syncError}
          actionTitle="Retry sync"
          onAction={() => void sync(true)}
          onDismiss={() => setSyncError(null)}
        />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={list}
        keyExtractor={i => i.id}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void sync(true)}
            tintColor={c.pri}
            colors={[c.pri]}
            progressBackgroundColor={c.surf}
          />
        }
        contentContainerStyle={{
          width: '100%',
          maxWidth: contentMaxWidth,
          alignSelf: 'center',
          paddingHorizontal: tokens.spacing.md,
          paddingTop: tokens.spacing.md,
          paddingBottom: tokens.spacing.section + tokens.spacing.lg,
          gap: space(10),
        }}
        ListEmptyComponent={
          items.length === 0 ? (
            <EmptyState
              title="No reports yet"
              message="Verify a claim in the Scanner and its evidence report will be saved here. Pull down to sync backend history."
              iconNode={<HistoryIcon color={c.muted} size={26} />}
            />
          ) : (
            <EmptyState
              title="No matching reports"
              message={
                query
                  ? `Nothing matches “${query}” under the ${filter} filter.`
                  : `No reports under the ${filter} filter yet.`
              }
              iconNode={<Search color={c.muted} size={26} />}
              actionTitle="Show all reports"
              onAction={() => {
                setQuery('');
                dispatch(setHistoryFilter('All'));
              }}
            />
          )
        }
        renderItem={({ item }) => {
          const saved = bookmarkIds.includes(item.id);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open report: ${item.attachment?.name ?? item.text}`}
              onPress={() => nav.navigate('ScanResult', { resultId: item.id })}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space(10),
                padding: tokens.spacing.regular,
                borderRadius: tokens.radius.lg,
                borderWidth: tokens.border.thin,
                borderColor: c.line,
                backgroundColor: c.surf,
                opacity: pressed ? tokens.opacity.pressed : deletingId === item.id ? 0.5 : 1,
              })}>
              <View style={{ flex: 1, gap: space(6) }}>
                <Body numberOfLines={2} style={{ ...typeScale.bodySmall, fontWeight: '600' }}>
                  {item.attachment?.name ?? item.text}
                </Body>
                <Row style={{ flexWrap: 'wrap', gap: space(8) }}>
                  {item.status === 'demo' ? (
                    <Chip label="Demo — not verified" color={c.warn} />
                  ) : (
                    <VerdictBadge verdict={item.verdict} />
                  )}
                  {saved ? (
                    <Bookmark color={c.pri} fill={c.pri} size={tokens.size.iconSmall} />
                  ) : null}
                  <Body muted style={typeScale.caption}>
                    {relativeTime(item.ts)} · {new Date(item.ts).toLocaleDateString()}
                    {item.category && item.category !== 'All' ? ` · ${item.category}` : ''}
                    {item.inputKind ? ` · ${item.inputKind}` : ''}
                  </Body>
                </Row>
              </View>
              <Pressable
                disabled={deletingId === item.id}
                onPress={() => confirmDelete(item)}
                accessibilityRole="button"
                accessibilityLabel={`Delete report: ${item.attachment?.name ?? item.text}`}
                hitSlop={4}
                style={({ pressed }) => ({
                  width: tokens.touch,
                  height: tokens.touch,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: tokens.radius.md,
                  opacity: pressed ? tokens.opacity.pressed : 1,
                })}>
                <Trash2 color={c.bad} size={tokens.size.icon} />
              </Pressable>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
