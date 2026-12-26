import React, { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Body, Btn, Card, H1, Row, Screen, Tile } from '../../components/common/ui';
import type { Nav } from '../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { openScan, toggleBookmark } from '../../store/slices/historySlice';
import {
  fetchServerNotifications, markServerNotificationRead,
} from '../../services/accountSync';
import type { ServerNotification } from '../../services/accountSync';
import { useTheme, verdictColor } from '../../theme/index';
import { space } from '../../theme/tokens';

/**
 * Notifications + saved bookmarks (legacy filename).
 * Server notifications come from GET /notifications: reply/like on your
 * comments (v9) and other account notices. This list polls while open.
 * Phone push arrives only after Firebase setup (see v9 steps); in-app
 * notifications work without it. Tapping a reply/like notification
 * opens that news discussion when the report is in History.
 */
export default function Notifications() {
  const { c } = useTheme();
  const nav = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const { items, bookmarkIds } = useAppSelector(s => s.history);
  const [serverNotes, setServerNotes] = useState<ServerNotification[]>([]);
  const [notesNote, setNotesNote] = useState<string | null>(null);
  const loadNotes = useCallback(async () => {
    try {
      setServerNotes(await fetchServerNotifications());
      setNotesNote(null);
    } catch {
      setNotesNote('Notifications unavailable. Saved reports below still work.');
    }
  }, []);
  useEffect(() => { loadNotes(); }, [loadNotes]);
  useFocusEffect(useCallback(() => { void loadNotes(); }, [loadNotes]));
  useEffect(() => {
    const timer = setInterval(() => { void loadNotes(); }, 15000);
    return () => clearInterval(timer);
  }, [loadNotes]);
  const openNotification = (n: ServerNotification) => {
    if (!n.isRead) markRead(n.id);
    // Open the news discussion: exact report id, or same news text in
    // History (the other account's check has a different report id).
    const match = items.find(i => i.id === n.reportId)
      ?? (n.newsPreview
        ? items.find(i => i.text.trim().startsWith(n.newsPreview.trim())
            || n.newsPreview.trim().startsWith(i.text.trim().slice(0, 80)))
        : undefined);
    if (match) {
      nav.navigate('ResultChat', { resultId: match.id });
    } else if (n.reportId) {
      Alert.alert('Notifications',
        'Search the same news again, then open Discuss > Nearby to see it.');
    }
  };
  const markRead = (id: string) => {
    setServerNotes(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
    markServerNotificationRead(id).catch(() => {
      setNotesNote('Could not update. Please try again.');
    });
  };
  const saved = bookmarkIds
    .map(id => items.find(i => i.id === id))
    .filter((item): item is (typeof items)[number] => Boolean(item));

  const confirmRemove = (id: string) => {
    Alert.alert('Remove bookmark?', 'The report stays in History; only the bookmark is removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => dispatch(toggleBookmark(id)) },
    ]);
  };

  return (
    <Screen>
      <View style={{ gap: space(4) }}>
        <H1>Notifications</H1>
        {notesNote ? <Body muted>{notesNote}</Body> : null}
      </View>
      {serverNotes.length ? (
        serverNotes.map(n => (
          <Card key={n.id} style={{ gap: space(6) }}
            onPress={() => openNotification(n)}
            accessibilityLabel={n.title}>
            <Body style={{ fontWeight: n.isRead ? '400' : '700' }}>{n.title}</Body>
            {n.body ? <Body muted>{n.body}</Body> : null}
            <Body muted>
              {n.type}{n.createdAt ? ` · ${new Date(n.createdAt).toLocaleString()}` : ''}
              {n.isRead ? ' · read' : ' · unread'}
            </Body>
            {!n.isRead ? (
              <Btn title="Mark read" variant="secondary" onPress={() => markRead(n.id)} />
            ) : null}
          </Card>
        ))
      ) : (
        <Body muted>No notifications yet.</Body>
      )}
      <Body style={{ fontWeight: '700' }}>Saved reports</Body>
      {saved.length ? (
        saved.map(h => (
          <Card key={h.id} style={{ gap: space(10) }}>
            <Row>
              <Tile text={String(h.score)} color={verdictColor(c, h.verdict)} />
              <View style={{ flex: 1, gap: space(2) }}>
                <Body numberOfLines={2} style={{ fontWeight: '600' }}>
                  {h.text}
                </Body>
                <Body muted>
                  {h.verdict} · {new Date(h.ts).toLocaleDateString()}
                  {h.status === 'demo' ? ' · demo sample, not a fact-check' : ''}
                </Body>
              </View>
            </Row>
            <View style={{ flexDirection: 'row', gap: space(10) }}>
              <Btn
                title="Reopen"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => {
                  dispatch(openScan(h.id));
                  nav.navigate('Scanner');
                }}
              />
              <Btn
                title="Remove"
                variant="danger"
                style={{ flex: 1 }}
                onPress={() => confirmRemove(h.id)}
              />
            </View>
          </Card>
        ))
      ) : (
        <Body muted style={{ textAlign: 'center', paddingVertical: space(48) }}>
          Nothing saved yet.{'\n'}Verify a claim, then bookmark its report.
        </Body>
      )}
    </Screen>
  );
}
