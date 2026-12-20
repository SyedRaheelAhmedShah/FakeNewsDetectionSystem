import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Gradient fill without a native gradient dependency: renders `steps` thin
 * bands interpolating between two hex colours. Fills its parent absolutely —
 * the parent should set overflow:'hidden' + borderRadius to clip it.
 * Non-hex colours fall back to a solid `from` fill.
 */

const parseHex = (hex: string): [number, number, number] | null => {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

export default function GradientFill({
  from,
  to,
  steps = 24,
  direction = 'vertical',
  style,
}: {
  from: string;
  to: string;
  steps?: number;
  direction?: 'vertical' | 'horizontal' | 'diagonal';
  style?: StyleProp<ViewStyle>;
}) {
  const bands = useMemo(() => {
    const a = parseHex(from);
    const b = parseHex(to);
    if (!a || !b || from === to) return null;
    const count = Math.max(2, Math.min(48, Math.round(steps)));
    return Array.from({ length: count }, (_, i) => mix(a, b, count === 1 ? 0 : i / (count - 1)));
  }, [from, to, steps]);

  if (!bands) {
    return (
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: from }, style]}
      />
    );
  }

  const horizontal = direction === 'horizontal';
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { flexDirection: horizontal ? 'row' : 'column' },
        direction === 'diagonal' ? { transform: [{ rotate: '-8deg' }, { scale: 1.25 }] } : null,
        style,
      ]}>
      {bands.map((color, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: color }} />
      ))}
    </View>
  );
}
