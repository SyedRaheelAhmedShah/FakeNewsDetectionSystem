import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { appConfig } from '../../config/app';
import { useT } from '../../hooks/useT';
import { useAppDispatch } from '../../store/hooks';
import { setSplashDone } from '../../store/slices/settingsSlice';
import { brandColors, dimension, radius, tokens } from '../../theme/tokens';

export default function SplashScreen() {
  const dispatch = useAppDispatch();
  const t = useT();
  const scale = useRef(new Animated.Value(tokens.motion.initialScale)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;

    // Respect the system "reduce motion" setting: show the final state immediately.
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (cancelled) return;
      if (reduce) {
        scale.setValue(1);
        fade.setValue(1);
        return;
      }
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, friction: tokens.motion.springFriction, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: tokens.motion.slow, useNativeDriver: true }),
      ]).start();
    });

    const timer = setTimeout(() => dispatch(setSplashDone()), appConfig.timing.splash);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, scale, fade]);

  const mark = dimension(tokens.size.brandLarge);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: tokens.spacing.lg, backgroundColor: brandColors.primary }}>
      <Animated.View style={{ alignItems: 'center', opacity: fade, transform: [{ scale }] }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: mark,
            height: mark,
            borderRadius: radius(tokens.radius.lg),
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: brandColors.glass,
            borderWidth: tokens.border.thin,
            borderColor: brandColors.glassBorder,
          }}
        >
          <ShieldCheck size={mark * tokens.size.glyphRatio} color={brandColors.onPrimary} />
        </View>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={tokens.maxFontScale}
          style={{ color: brandColors.onPrimary, fontSize: tokens.type.display, fontWeight: '800', letterSpacing: tokens.tracking.tight, marginTop: tokens.spacing.md }}
        >
          {appConfig.name}
        </Text>
        <Text
          maxFontSizeMultiplier={tokens.maxFontScale}
          style={{ color: brandColors.onPrimaryMuted, fontSize: tokens.type.body, textAlign: 'center', marginTop: tokens.spacing.xs }}
        >
          {t(appConfig.tagline)}
        </Text>
        <Text
          maxFontSizeMultiplier={tokens.maxFontScale}
          style={{ color: brandColors.onPrimaryMuted, fontSize: tokens.type.small, textAlign: 'center', marginTop: tokens.spacing.xs }}
        >
          {t('Evidence first — model scores alone are not proof.')}
        </Text>
      </Animated.View>
      <ActivityIndicator accessibilityLabel={t('Loading')} color={brandColors.onPrimary} style={{ marginTop: tokens.spacing.section + tokens.spacing.sm }} />
    </View>
  );
}
