import React, { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { dimension, font, space, tokens, typeScale } from '../../theme/tokens';
import { useTheme } from '../../theme';
import { Body } from '../common/ui';
import { formatScore } from '../common/sections';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Ring gauge. `score` is a percentage 0–100; pass null when the value is
 * unavailable — it renders "— / Unavailable", never a fabricated 0%.
 * The centre label must say what the number is (e.g. "model confidence"),
 * because a bare percentage invites reading it as factual certainty.
 */
export default function Gauge({
  score,
  color,
  label,
  size = 168,
}: {
  score: number | null;
  color: string;
  label?: string;
  size?: number;
}) {
  const { c } = useTheme();
  const available = score != null && Number.isFinite(score);
  const value = available ? Math.max(0, Math.min(100, score)) : 0;
  const stroke = Math.max(8, size * 0.07);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const a = Animated.timing(anim, {
      toValue: value,
      duration: tokens.motion.slow,
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [anim, value]);

  const dashOffset = anim.interpolate({
    inputRange: [0, 100],
    outputRange: [circumference, 0],
  });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        available
          ? `${label ?? 'Score'}: ${Math.round(value)} percent`
          : `${label ?? 'Score'} unavailable`
      }
      accessibilityValue={available ? { min: 0, max: 100, now: Math.round(value) } : undefined}
      style={{
        width: dimension(size),
        height: dimension(size),
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={c.soft}
          strokeWidth={stroke}
          fill="none"
        />
        {available ? (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={dashOffset}
            rotation={-90}
            originX={size / 2}
            originY={size / 2}
          />
        ) : null}
      </Svg>
      <Text
        maxFontSizeMultiplier={tokens.maxFontScale}
        style={{ fontSize: font(size * 0.21), lineHeight: font(size * 0.25), color: c.text, fontWeight: '800' }}>
        {available ? `${Math.round(value)}%` : '—'}
      </Text>
      <Text
        maxFontSizeMultiplier={tokens.maxFontScale}
        style={{ ...typeScale.caption, color: c.muted, textAlign: 'center', paddingHorizontal: space(18) }}>
        {available ? (label ?? 'score') : 'Unavailable'}
      </Text>
    </View>
  );
}

/**
 * Weighted evidence meter for the backend decision scores. Support and
 * contradict scores are weighted evidence totals (not percentages), shown as
 * decimals against the strong-evidence threshold the backend reports.
 * Renders nothing when neither score is present.
 */
export function EvidenceMeter({
  supportScore,
  contradictScore,
  strongThreshold,
}: {
  supportScore: number | null;
  contradictScore: number | null;
  strongThreshold: number | null;
}) {
  const { c } = useTheme();
  if (supportScore == null && contradictScore == null) return null;
  const threshold = strongThreshold != null && strongThreshold > 0 ? strongThreshold : null;
  // Scale bars to the larger of (scores, threshold) so the threshold tick and
  // both bars share one honest scale; cap display at 1.25× that scale.
  const scaleMax = Math.max(supportScore ?? 0, contradictScore ?? 0, threshold ?? 0, 0.01) * 1.15;
  const widthPct = (v: number | null) =>
    v == null ? 0 : Math.max(0, Math.min(100, (v / scaleMax) * 100));

  const RowBar = ({
    label,
    value,
    color,
  }: {
    label: string;
    value: number | null;
    color: string;
  }) => (
    <View style={{ gap: space(4) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Body style={{ ...typeScale.caption, fontWeight: '700', color }}>{label}</Body>
        <Body muted style={typeScale.caption}>
          {formatScore(value) ?? 'not scored'}
        </Body>
      </View>
      <View
        accessible
        accessibilityLabel={`${label} evidence score ${formatScore(value) ?? 'unavailable'}${
          threshold ? `, strong-evidence threshold ${formatScore(threshold)}` : ''
        }`}
        style={{
          height: dimension(10),
          borderRadius: tokens.radius.pill,
          backgroundColor: c.soft,
          overflow: 'visible',
          justifyContent: 'center',
        }}>
        <View
          style={{
            width: `${widthPct(value)}%`,
            height: '100%',
            borderRadius: tokens.radius.pill,
            backgroundColor: color,
          }}
        />
        {threshold ? (
          <View
            style={{
              position: 'absolute',
              left: `${widthPct(threshold)}%`,
              width: 2,
              height: dimension(16),
              borderRadius: 1,
              backgroundColor: c.text,
              opacity: 0.65,
            }}
          />
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={{ gap: space(10), alignSelf: 'stretch' }}>
      <RowBar label="Supporting evidence" value={supportScore} color={c.likelyReal} />
      <RowBar label="Contradicting evidence" value={contradictScore} color={c.likelyFalse} />
      <Body muted style={typeScale.caption}>
        Weighted evidence scores from retrieved sources
        {threshold ? `; the tick marks the strong-evidence threshold (${formatScore(threshold)})` : ''}.
        These are not percentages or probabilities.
      </Body>
    </View>
  );
}
