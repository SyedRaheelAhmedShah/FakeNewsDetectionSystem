import { dimension, radius, space } from '../../theme/tokens';
import React from 'react';
import { View } from 'react-native';
import { Body, Card, Eyebrow, H1, Screen } from '../../components/common/ui';

import { useTheme } from '../../theme/index';

export default function TrendingScreen() {
  const { c } = useTheme();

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
