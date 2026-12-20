import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, BackHandler, FlatList, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Btn, H1 } from '../../components/common/ui';
import { FileSearch, Languages, Scale, ShieldCheck } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { saveOnboarding } from '../../services/sessionStorage';
import { useAppDispatch } from '../../store/hooks';
import { setOnboarded } from '../../store/slices/settingsSlice';
import { tint, useTheme } from '../../theme/index';
import { dimension, radius, tokens } from '../../theme/tokens';
import { clamp } from '../../utils/helpers';
import { useResponsive } from '../../utils/responsive';

interface Slide { icon: LucideIcon; title: string; body: string }

/**
 * Honest onboarding copy: VeriCheck combines ML writing-style models with
 * retrieved evidence, and reliable evidence outweighs the model. When
 * evidence is insufficient or conflicting the verdict is Unverified —
 * never a forced Real/Fake.
 */
const ONBOARDING: readonly Slide[] = [
  {
    icon: ShieldCheck,
    title: 'Meet VeriCheck',
    body: 'Paste a headline, article or claim. VeriCheck extracts the checkable claims and verifies them against real sources.',
  },
  {
    icon: FileSearch,
    title: 'Evidence first',
    body: 'The backend searches news and fact-check sources for evidence that supports or contradicts each claim, and shows you those sources.',
  },
  {
    icon: Scale,
    title: 'Models assist, evidence decides',
    body: 'Machine-learning models score writing style, but that is not proof. Reliable retrieved evidence outweighs the model, and weak or conflicting evidence means Unverified.',
  },
  {
    icon: Languages,
    title: 'Built for Pakistan, honest about limits',
    body: 'English and Urdu interface options, with Pakistan-focused news sources. Models can be wrong — always check important claims against the linked evidence.',
  },
];
const LAST = ONBOARDING.length - 1;
const DOT = tokens.spacing.sm;
const DOT_ACTIVE = tokens.spacing.lg;

export default function OnboardingScreen() {
  const { c } = useTheme();
  const dispatch = useAppDispatch();
  const { width, height, isLandscape, gutter, formMaxWidth } = useResponsive();

  const listRef = useRef<FlatList<Slide>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [pageWidth, setPageWidth] = useState(width);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const last = index === LAST;

  const goTo = useCallback(
    (next: number) => {
      const target = clamp(next, 0, LAST);
      listRef.current?.scrollToOffset({ offset: target * pageWidth, animated: true });
      setIndex(target);
    },
    [pageWidth],
  );

  const finish = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveOnboarding();
      dispatch(setOnboarded());
    } catch {
      setSaving(false);
      Alert.alert('Storage error', 'Please try again.');
    }
  }, [dispatch, saving]);

  // Keep the current page aligned when the page width changes (rotation, split-screen).
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: index * pageWidth, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWidth]);

  // Android back steps through the slides before leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index === 0) return false;
      goTo(index - 1);
      return true;
    });
    return () => sub.remove();
  }, [goTo, index]);

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: false, // dot width/colour are layout properties
    listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth > 0) setIndex(clamp(Math.round(e.nativeEvent.contentOffset.x / pageWidth), 0, LAST));
    },
  });

  const hero = clamp(Math.min(width, height) * tokens.size.hero.ratio, tokens.size.hero.min, tokens.size.hero.max);

  const renderSlide = ({ item }: { item: Slide }) => {
    const Icon = item.icon;
    return (
    <View
      style={{
        width: pageWidth,
        flexDirection: isLandscape ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: isLandscape ? gutter : tokens.spacing.md,
        paddingHorizontal: gutter,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: hero, height: hero, borderRadius: radius(hero / tokens.size.hero.radiusDivisor), alignItems: 'center', justifyContent: 'center', backgroundColor: tint(c.pri2, '22') }}
      >
        <Icon size={hero * tokens.size.hero.glyphRatio} color={c.pri} />
      </View>
      <View style={{ flexShrink: 1, maxWidth: formMaxWidth, alignItems: isLandscape ? 'flex-start' : 'center', gap: tokens.spacing.regular }}>
        <H1 style={{ textAlign: isLandscape ? 'left' : 'center' }}>{item.title}</H1>
        <Body muted style={{ textAlign: isLandscape ? 'left' : 'center', fontSize: tokens.type.subtitle }}>
          {item.body}
        </Body>
      </View>
    </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ alignItems: 'flex-end', paddingHorizontal: gutter, minHeight: dimension(tokens.touch) }}>
        {!last ? <Btn title="Skip" variant="ghost" disabled={saving} onPress={finish} /> : null}
      </View>

      <View style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => setPageWidth(e.nativeEvent.layout.width)}>
        <FlatList
          ref={listRef}
          data={[...ONBOARDING]}
          keyExtractor={item => item.title}
          renderItem={renderSlide}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          getItemLayout={(_, i) => ({ length: pageWidth, offset: pageWidth * i, index: i })}
          style={{ flex: 1 }}
          contentContainerStyle={{ alignItems: 'center' }}
        />
      </View>

      <View style={{ paddingHorizontal: gutter, paddingBottom: tokens.spacing.md, gap: tokens.spacing.md, width: '100%', maxWidth: formMaxWidth + gutter * 2, alignSelf: 'center' }}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`Slide ${index + 1} of ${ONBOARDING.length}: ${ONBOARDING[index].title}`}
          accessibilityValue={{ min: 1, max: ONBOARDING.length, now: index + 1 }}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: tokens.spacing.compact }}
        >
          {ONBOARDING.map((slide, i) => {
            const range = [(i - 1) * pageWidth, i * pageWidth, (i + 1) * pageWidth];
            return (
              <Animated.View
                key={slide.title}
                style={{
                  height: DOT,
                  borderRadius: radius(tokens.radius.sm),
                  width: scrollX.interpolate({ inputRange: range, outputRange: [DOT, DOT_ACTIVE, DOT], extrapolate: 'clamp' }),
                  backgroundColor: scrollX.interpolate({ inputRange: range, outputRange: [c.line, c.pri, c.line], extrapolate: 'clamp' }),
                }}
              />
            );
          })}
        </View>

        <View style={{ gap: tokens.spacing.sm }}>
          <Btn title={last ? 'Get Started' : 'Next'} loading={last && saving} onPress={() => (last ? finish() : goTo(index + 1))} />
          <View style={{ minHeight: dimension(tokens.touch) }}>
            {index > 0 ? <Btn title="Back" variant="ghost" onPress={() => goTo(index - 1)} /> : null}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
