import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { tokens, useTheme } from '../../theme';
import { radius } from '../../theme/tokens';
import { useT } from '../../hooks/useT';
import { scorePassword, type StrengthLevel } from '../../validation/passwordStrength';

const SEGMENTS = 4;
const LABELS: Record<StrengthLevel, string> = {
  empty: '',
  weak: 'Weak password',
  fair: 'Fair password',
  good: 'Good password',
  strong: 'Strong password',
};

/** Advisory strength meter; renders nothing until the user starts typing. */
export default function PasswordStrength({ password }: { password: string }) {
  const { c } = useTheme();
  const t = useT();
  const { score, level } = useMemo(() => scorePassword(password), [password]);
  if (level === 'empty') return null;

  const color = score <= 1 ? c.bad : score === 2 ? c.warn : c.ok;
  return (
    <View
      accessible
      accessibilityLabel={t(LABELS[level])}
      accessibilityValue={{ min: 1, max: SEGMENTS, now: score }}
      style={{ gap: tokens.spacing.xs }}
    >
      <View style={{ flexDirection: 'row', gap: tokens.spacing.xs }}>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <View
            key={i}
            style={{ flex: 1, height: tokens.spacing.xs, borderRadius: radius(tokens.radius.sm), backgroundColor: i < score ? color : c.line }}
          />
        ))}
      </View>
      <Text maxFontSizeMultiplier={tokens.maxFontScale} style={{ fontSize: tokens.type.small, color }}>
        {t(LABELS[level])}
      </Text>
    </View>
  );
}
