import React, { useMemo } from 'react';
import { TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainTabParamList, RootParamList } from '../../navigation/types';
import {
  Screen,
  Body,
  H1,
  Btn,
  Pill,
  PillRow,
  VerdictBadge,
} from '../../components/common/ui';
import {
  Notice,
  SectionCard,
  StatGrid,
  StatTile,
} from '../../components/common/sections';
import { appConfig } from '../../config/app';
import { USE_MOCK } from '../../config';
import { tokens, useTheme, verdictColor } from '../../theme';
import { useAppSelector, useAppDispatch } from '../../store/hooks';
import { setCity, setHomeCategory } from '../../store/slices/settingsSlice';
import type { Verdict } from '../../types';

const VERDICTS: Verdict[] = [
  'Verified',
  'Likely False',
  'Misleading',
  'Unverified',
];
const RECENT_LIMIT = 3;

export default function HomeScreen({
  navigation,
}: BottomTabScreenProps<MainTabParamList, 'Home'>) {
  const { c } = useTheme();
  const rootNavigation =
    useNavigation<NativeStackNavigationProp<RootParamList>>();
  const dispatch = useAppDispatch();
  const city = useAppSelector(s => s.settings.city);
  const items = useAppSelector(s => s.history.items);
  const category = useAppSelector(s => s.settings.homeCategory);
  const recent = useMemo(
    () => [...items].sort((a, b) => b.ts - a.ts).slice(0, RECENT_LIMIT),
    [items],
  );
  // Demo records are excluded so they never count as real verdicts.
  const real = items.filter(i => i.status !== 'demo');

  return (
    <Screen>
      <H1>VeriCheck</H1>
      <Body muted>Check a claim before you share it.</Body>
      {USE_MOCK && (
        <Notice
          tone="warning"
          message="Demo mode: sign-in is simulated on this device."
        />
      )}
      <Btn title="Verify Now" onPress={() => navigation.navigate('Scanner')} />

      <SectionCard title="Your reports">
        <StatGrid>
          {VERDICTS.map(v => (
            <StatTile
              key={v}
              label={v}
              color={verdictColor(c, v)}
              value={real.filter(i => i.verdict === v).length}
            />
          ))}
        </StatGrid>
      </SectionCard>

      <SectionCard title="Recent checks">
        {recent.length === 0 && (
          <Body muted>
            No checks yet. Verify a claim and it will appear here.
          </Body>
        )}
        {recent.map(item => (
          <TouchableOpacity
            key={item.id}
            accessibilityRole="button"
            onPress={() =>
              rootNavigation.navigate('ScanResult', { resultId: item.id })
            }
            style={{ minHeight: tokens.touch, gap: tokens.spacing.compact }}
          >
            <Body numberOfLines={2}>{item.text}</Body>
            {item.status === 'demo' ? (
              <Body muted>Demo record, not verified</Body>
            ) : (
              <VerdictBadge verdict={item.verdict} />
            )}
          </TouchableOpacity>
        ))}
      </SectionCard>

      <SectionCard title="Trending misinformation">
        <PillRow>
          {appConfig.categories.map(v => (
            <Pill
              key={v}
              label={v}
              selected={category === v}
              onPress={() => dispatch(setHomeCategory(v))}
            />
          ))}
        </PillRow>
        <Body muted>No live feed is connected yet.</Body>
      </SectionCard>

      <SectionCard title="Regional alerts">
        <PillRow>
          {appConfig.cities.map(v => (
            <Pill
              key={v}
              label={v}
              selected={city === v}
              onPress={() => dispatch(setCity(v))}
            />
          ))}
        </PillRow>
        <Body muted>
          No alert feed is connected yet. This does not mean there are no
          alerts.
        </Body>
      </SectionCard>
    </Screen>
  );
}
