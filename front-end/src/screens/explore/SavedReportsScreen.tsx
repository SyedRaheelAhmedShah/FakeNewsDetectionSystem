/**
 * Saved reports — bookmarked and past verification reports, fully offline.
 *
 * Everything here reads Redux history stored on this device: no network is
 * needed to browse, search, open, or share a text report (buildTextReport,
 * composed on-device). Server-generated PDF export is requested from the
 * backend (requestReportPdf) and honestly reported as pending until that
 * endpoint exists; when it returns a URL, the URL is opened.
 */
import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, Share, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Bookmark, BookmarkCheck, ChevronRight, FileDown, FileText, History as HistoryIcon,
  Search, Share2, WifiOff,
} from 'lucide-react-native';
import {
  Banner, Body, Btn, Card, Chip, EmptyState, Eyebrow, H2, IconButton, Row,
  Screen, SegmentedControl, VerdictBadge,
} from '../../components/common/ui';
import { errorMessage, formatDateTime, relativeTime } from '../../components/common/sections';
import { space, tokens, typeScale, useTheme } from '../../theme';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { toggleBookmark } from '../../store/slices/historySlice';
import { buildTextReport, requestReportPdf } from '../../services/featuresApi';
import { isBackendPendingError } from '../../services/discuss';
import type { Analysis } from '../../types';

type Tab = 'bookmarked' | 'all';

export default function SavedReportsScreen() {
  const { c } = useTheme();
  const nav = useNavigation<any>();
  const dispatch = useAppDispatch();
  const items = useAppSelector(s => s.history.items);
  const bookmarkIds = useAppSelector(s => s.history.bookmarkIds);
  const user = useAppSelector(s => s.auth.user);
  const displayName = user?.name ?? 'VeriCheck user';

  const [tab, setTab] = useState<Tab>('bookmarked');
  const [query, setQuery] = useState('');
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [pdfNote, setPdfNote] = useState<string | null>(null);

  const bookmarked = useMemo(
    () => items.filter(i => bookmarkIds.includes(i.id)),
    [items, bookmarkIds],
  );

  const visible = useMemo(() => {
    const base = tab === 'bookmarked' ? bookmarked : items;
    const q = query.trim().toLowerCase();
    return [...base]
      .sort((a, b) => b.ts - a.ts)
      .filter(item => {
        if (!q) return true;
        const haystack = [
          item.text,
          item.verdict,
          item.category ?? '',
          item.attachment?.name ?? '',
          ...(item.report?.sources ?? []),
          ...(item.report?.evidence.map(e => e.domain ?? e.publisher ?? '') ?? []),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [tab, bookmarked, items, query]);

  const shareTextReport = (item: Analysis) => {
    Share.share({
      title: 'VeriCheck report (text)',
      message: buildTextReport(item),
    }).catch(() => Alert.alert('Share failed', 'Please retry.'));
  };

  const exportPdf = async (item: Analysis) => {
    if (pdfBusyId) return;
    setPdfBusyId(item.id);
    setPdfNote(null);
    try {
      const pdf = await requestReportPdf(item.id, { displayName });
      if (pdf?.url && /^https?:\/\//i.test(pdf.url)) {
        await Linking.openURL(pdf.url);
        setPdfNote(
          pdf.expiresAt
            ? `PDF opened. The download link expires ${formatDateTime(pdf.expiresAt)}.`
            : 'PDF opened.',
        );
      } else {
        setPdfNote('The backend did not return a PDF link for this report. The text report share works now.');
      }
    } catch (e) {
      setPdfNote(
        isBackendPendingError(e)
          ? 'PDF export: backend update pending. The formatted text report (Share) is composed on-device and works now; server-generated PDF arrives with the backend phase.'
          : `PDF export unavailable: ${errorMessage(e)} The text report share works now.`,
      );
    } finally {
      setPdfBusyId(null);
    }
  };

  const renderItem = (item: Analysis) => {
    const saved = bookmarkIds.includes(item.id);
    const evidenceCount = item.report?.evidence.length ?? 0;
    return (
      <Card key={item.id} animate={false} style={{ gap: space(10) }}>
        <Pressable
          onPress={() => nav.navigate('ScanResult', { resultId: item.id })}
          accessibilityRole="button"
          accessibilityLabel={`Open report: ${item.text}. Verdict ${item.verdict}. ${formatDateTime(item.ts)}`}
          style={({ pressed }) => ({
            gap: space(8),
            opacity: pressed ? tokens.opacity.pressed : 1,
          })}>
          <Row style={{ justifyContent: 'space-between', gap: space(10) }}>
            <VerdictBadge verdict={item.verdict} />
            <Row style={{ gap: space(4) }}>
              <Body muted style={typeScale.caption}>
                {relativeTime(item.ts)}
              </Body>
              <ChevronRight color={c.muted} size={tokens.size.iconSmall} />
            </Row>
          </Row>
          <Body numberOfLines={3} style={typeScale.bodyStrong}>
            {item.text || item.attachment?.name || 'Untitled report'}
          </Body>
          <Row style={{ flexWrap: 'wrap', gap: space(8) }}>
            <Chip label={formatDateTime(item.ts)} color={c.muted} />
            {evidenceCount > 0 ? (
              <Chip
                label={`${evidenceCount} evidence source${evidenceCount === 1 ? '' : 's'}`}
                color={c.pri}
              />
            ) : null}
            {item.category && item.category !== 'All' ? (
              <Chip label={item.category} color={c.muted} />
            ) : null}
            {item.status === 'demo' ? <Chip label="Demo record" color={c.warn} /> : null}
          </Row>
        </Pressable>

        <Row style={{ gap: space(8), alignItems: 'stretch' }}>
          <IconButton
            label={saved ? 'Remove bookmark' : 'Bookmark report'}
            variant="soft"
            onPress={() => dispatch(toggleBookmark(item.id))}>
            {saved ? (
              <BookmarkCheck color={c.pri} size={tokens.size.icon} />
            ) : (
              <Bookmark color={c.muted} size={tokens.size.icon} />
            )}
          </IconButton>
          <View style={{ flex: 1 }}>
            <Btn
              title="Share text report"
              variant="secondary"
              iconNode={<Share2 color={c.text} size={tokens.size.iconSmall} />}
              accessibilityLabel={`Share text report for: ${item.text}`}
              onPress={() => shareTextReport(item)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Btn
              title="PDF"
              variant="secondary"
              loading={pdfBusyId === item.id}
              disabled={pdfBusyId !== null && pdfBusyId !== item.id}
              iconNode={<FileDown color={c.text} size={tokens.size.iconSmall} />}
              accessibilityLabel={`Export PDF for: ${item.text}`}
              onPress={() => void exportPdf(item)}
            />
          </View>
        </Row>
      </Card>
    );
  };

  return (
    <Screen>
      <View style={{ gap: space(6) }}>
        <Eyebrow>Saved reports</Eyebrow>
        <H2>Your reports, offline</H2>
        <Body muted>
          {items.length} report{items.length === 1 ? '' : 's'} on this device ·{' '}
          {bookmarked.length} bookmarked. Browsing, searching and text export
          need no connection.
        </Body>
      </View>

      <Row style={{ gap: space(8) }}>
        <WifiOff color={c.ok} size={16} />
        <Body muted style={{ ...typeScale.caption, flex: 1 }}>
          Offline-ready: reports are stored on this device. Only PDF export
          asks the backend.
        </Body>
      </Row>

      <SegmentedControl<Tab>
        value={tab}
        onChange={setTab}
        options={[
          {
            value: 'bookmarked',
            label: `Bookmarked (${bookmarked.length})`,
            iconNode: (
              <BookmarkCheck color={tab === 'bookmarked' ? c.pri : c.muted} size={16} />
            ),
          },
          {
            value: 'all',
            label: `All reports (${items.length})`,
            iconNode: (
              <HistoryIcon color={tab === 'all' ? c.pri : c.muted} size={16} />
            ),
          },
        ]}
      />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space(8),
          minHeight: tokens.touch,
          paddingHorizontal: space(14),
          borderRadius: tokens.radius.md,
          borderWidth: tokens.border.thin,
          borderColor: c.line,
          backgroundColor: c.surf,
        }}>
        <Search color={c.muted} size={tokens.size.icon} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search claim, verdict, source…"
          placeholderTextColor={c.muted}
          accessibilityLabel="Search saved reports"
          returnKeyType="search"
          style={{ flex: 1, color: c.text, ...typeScale.body, paddingVertical: space(10) }}
        />
      </View>

      {pdfNote ? (
        <Banner tone="info" message={pdfNote} onDismiss={() => setPdfNote(null)} />
      ) : null}

      {visible.length === 0 ? (
        <Card animate={false}>
          <EmptyState
            title={
              query.trim()
                ? 'No reports match your search'
                : tab === 'bookmarked'
                  ? 'No bookmarked reports yet'
                  : 'No reports yet'
            }
            message={
              query.trim()
                ? `Nothing in ${tab === 'bookmarked' ? 'bookmarked' : 'saved'} reports matches "${query.trim()}". Try a source name or a word from the claim.`
                : tab === 'bookmarked'
                  ? 'Bookmark a report from its result screen (or the bookmark button in All reports) and it will be kept here for offline reading.'
                  : 'Verify a claim and its report is saved here automatically, ready to read and share offline.'
            }
            iconNode={<FileText color={c.pri} size={26} />}
            actionTitle={query.trim() ? 'Clear search' : 'Verify a claim'}
            onAction={() => (query.trim() ? setQuery('') : nav.navigate('Scanner'))}
          />
        </Card>
      ) : (
        visible.map(renderItem)
      )}
    </Screen>
  );
}
