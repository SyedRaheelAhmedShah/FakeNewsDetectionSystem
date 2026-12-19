import { space } from '../../theme/tokens';
import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Body, Btn, Card, H1, Row, Screen, Tile } from '../../components/common/ui';
import { useTheme, verdictColor } from '../../theme/index';
import { Nav } from '../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { openScan, toggleBookmark } from '../../store/slices/historySlice';

export default function Notifications() {
  const { c } = useTheme();
  const nav = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const { items, bookmarkIds } = useAppSelector(s => s.history);
  const saved = bookmarkIds.map(id => items.find(i => i.id === id)).filter(Boolean) as typeof items;

  return (
    <Screen>
      <H1>Saved Bookmarks</H1>
      {saved.length ? (
        saved.map(h => (
          <Card key={h.id} style={{ gap: space(10) }}>
            <Row>
              <Tile text={String(h.score)} color={verdictColor(c, h.verdict)} />
              <Body numberOfLines={2} style={{ flex: 1, fontWeight: '600' }}>{h.text}</Body>
            </Row>
            <View style={{ flexDirection: 'row', gap: space(10) }}>
              <Btn title="Reopen" icon="👁️" variant="secondary" style={{ flex: 1 }} onPress={() => { dispatch(openScan(h.id)); nav.navigate('Scanner'); }} />
              <Btn title="Remove" icon="🗑️" variant="danger" style={{ flex: 1 }} onPress={() => dispatch(toggleBookmark(h.id))} />
            </View>
          </Card>
        ))
      ) : (
        <Body muted style={{ textAlign: 'center', paddingVertical: space(48) }}>Nothing saved yet.{'\n'}Scan something and tap Save.</Body>
      )}
    </Screen>
  );
}
