import { dimension, radius, space } from '../../theme/tokens';
import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Body, Btn, Card, Eyebrow, H1, Screen, VerdictBadge } from '../../components/common/ui';

import { useTheme } from '../../theme/index';
import { Nav } from '../../navigation/types';
import { useAppDispatch } from '../../store/hooks';
import { queueScan } from '../../store/slices/historySlice';

export default function TrendingScreen() {
  const { c } = useTheme();
  const nav = useNavigation<Nav>();
  const dispatch = useAppDispatch();

  return (
    <Screen>
      <View style={{ gap: space(4) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(6) }}>
          <View style={{ width: dimension(8), height: dimension(8), borderRadius: radius(4), backgroundColor: c.bad }} />
          <Eyebrow>Not connected</Eyebrow>
        </View>
        <H1>Misinformation Radar</H1>
      </View>
      <Card><Body muted>Live news will appear when the news service is connected.</Body></Card>
    </Screen>
  );
}
