import React from 'react';
import { Alert, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Body, Btn, Card, Eyebrow, H1, Row, Screen, Tile } from '../../components/common/ui';
import type { Nav } from '../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { openScan, toggleBookmark } from '../../store/slices/historySlice';
import { useTheme, verdictColor } from '../../theme/index';
import { space } from '../../theme/tokens';

/**
 * Saved bookmarks (kept under the legacy Notifications filename).
 * Bookmarks are local to this device and this profile; there is no push
 * notification service connected, so nothing here is a live alert.
 * Not currently registered as a route — History covers saved reports.
 */
export default function Notifications() {
  const { c } = useTheme();
  const nav = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const { items, bookmarkIds } = useAppSelector(s => s.history);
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
        <Eyebrow>Saved on this device</Eyebrow>
        <H1>Saved Bookmarks</H1>
        <Body muted>
          Bookmarked reports from your local history. No push alerts are connected.
        </Body>
      </View>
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
