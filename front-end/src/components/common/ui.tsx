import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Eye, EyeOff, Info, TriangleAlert, WifiOff, X } from 'lucide-react-native';
import { brandColors, dimension, elevation, font, radius, space, tokens, typeScale } from '../../theme/tokens';
import { tint, useTheme, verdictColor, verdictSoft } from '../../theme/index';
import { useResponsive } from '../../utils/responsive';
import { useT } from '../../hooks/useT';
import GradientFill from './Gradient';
import { VerdictIcon } from './Icons';
import type { Verdict } from '../../types/index';

/**
 * Core UI kit. Original exports/signatures are preserved (Screen, Card,
 * Eyebrow, H1, Body, Btn, Field, Pill, PillRow, VerdictBadge, Bar, Tile, Row);
 * Skeleton, EmptyState, ErrorState, Banner, ProgressSteps, Chip, Divider,
 * IconButton and SegmentedControl are additive.
 * Every pressable is >= 48dp, labelled, and has a visible pressed state.
 */

/* ---------------------------------- Screen --------------------------------- */

export const Screen = ({
  children,
  bottom = 120,
  refreshing,
  onRefresh,
}: {
  children: React.ReactNode;
  bottom?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) => {
  const { c } = useTheme();
  const { contentMaxWidth } = useResponsive();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{
        width: '100%',
        maxWidth: contentMaxWidth,
        alignSelf: 'center',
        paddingHorizontal: tokens.spacing.md,
        paddingTop: tokens.spacing.md,
        paddingBottom: bottom + insets.bottom,
        gap: space(14),
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={c.pri}
            colors={[c.pri]}
            progressBackgroundColor={c.surf}
          />
        ) : undefined
      }>
      {children}
    </ScrollView>
  );
};

/* ----------------------------------- Card ---------------------------------- */

export const Card = ({
  children,
  style,
  onPress,
  accessibilityLabel,
  animate = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  animate?: boolean;
}) => {
  const { c, isDark } = useTheme();
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;
  useEffect(() => {
    if (!animate) return;
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: tokens.motion.base,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [animate, progress]);

  const base: ViewStyle = {
    backgroundColor: c.surf,
    borderColor: c.line,
    borderWidth: tokens.border.thin,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.md,
    ...(isDark ? elevation.none : elevation.sm),
  };
  const entrance = {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [tokens.motion.entranceOffset, 0],
        }),
      },
    ],
  };

  if (onPress) {
    return (
      <Animated.View style={entrance}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [
            base,
            style,
            pressed
              ? { opacity: tokens.opacity.pressed, transform: [{ scale: tokens.motion.pressScale }] }
              : null,
          ]}>
          {children}
        </Pressable>
      </Animated.View>
    );
  }
  return <Animated.View style={[base, style, entrance]}>{children}</Animated.View>;
};

/* -------------------------------- Typography ------------------------------- */

export const Eyebrow = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Text maxFontSizeMultiplier={tokens.maxFontScale} style={[{ ...typeScale.eyebrow, textTransform: 'uppercase', color: c.muted }, style]}>
      {typeof children === 'string' ? t(children) : children}
    </Text>
  );
};

export const H1 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Text accessibilityRole="header" style={[{ ...typeScale.h1, color: c.text }, style]}>
      {typeof children === 'string' ? t(children) : children}
    </Text>
  );
};

export const H2 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Text accessibilityRole="header" style={[{ ...typeScale.h2, color: c.text }, style]}>
      {typeof children === 'string' ? t(children) : children}
    </Text>
  );
};

export const Body = ({
  children,
  style,
  muted,
  numberOfLines,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  muted?: boolean;
  numberOfLines?: number;
}) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[{ ...typeScale.body, color: muted ? c.muted : c.text }, style]}>
      {typeof children === 'string' ? t(children) : children}
    </Text>
  );
};

/* ---------------------------------- Button --------------------------------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export const Btn = ({
  title,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  icon,
  iconNode,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: Variant;
  icon?: string;
  iconNode?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) => {
  const { c, isDark } = useTheme();
  const t = useT();
  const primary = variant === 'primary';
  const color = primary ? c.onPrimary : variant === 'danger' ? c.bad : c.text;
  const isDisabled = !!(disabled || loading);
  const content = (
    <>
      {loading ? (
        <ActivityIndicator color={color} accessibilityLabel={t('Loading')} />
      ) : (
        iconNode ?? (icon ? <Text style={{ fontSize: font(16) }}>{icon}</Text> : null)
      )}
      <Text
        maxFontSizeMultiplier={tokens.maxFontScale}
        style={{
          color,
          flexShrink: 1,
          textAlign: 'center',
          ...(primary ? typeScale.button : typeScale.buttonSmall),
          fontSize: font(primary ? 16 : 14),
        }}>
        {t(title)}
      </Text>
    </>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t(title)}
      accessibilityState={{ disabled: isDisabled, busy: !!loading }}
      style={({ pressed }) => [
        sharedStyles.buttonRow,
        primary ? sharedStyles.primaryButton : sharedStyles.secondaryButton,
        primary
          ? {
              backgroundColor: c.pri,
              shadowColor: c.pri,
              shadowOpacity: isDark ? 0.25 : 0.35,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: dimension(8) },
              elevation: 6,
            }
          : {
              backgroundColor: variant === 'ghost' ? 'transparent' : c.surf,
              borderWidth: variant === 'ghost' ? 0 : tokens.border.thin,
              borderColor: variant === 'danger' ? tint(c.bad, '66') : c.line,
            },
        { opacity: disabled ? tokens.opacity.disabled : pressed ? tokens.opacity.pressed : 1 },
        pressed && !isDisabled ? { transform: [{ scale: tokens.motion.pressScale }] } : null,
        style,
      ]}>
      {primary ? <GradientFill from={c.pri} to={brandColors.gradientEnd} direction="diagonal" /> : null}
      {content}
    </Pressable>
  );
};

/** Round/square icon-only button; `label` is required for screen readers. */
export const IconButton = ({
  label,
  onPress,
  children,
  disabled,
  variant = 'soft',
  badge,
  style,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  variant?: 'soft' | 'ghost' | 'primary' | 'danger';
  badge?: number;
  style?: StyleProp<ViewStyle>;
}) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        {
          width: tokens.touch,
          height: tokens.touch,
          borderRadius: tokens.radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor:
            variant === 'primary' ? c.pri : variant === 'soft' ? c.soft : 'transparent',
          borderWidth: variant === 'soft' ? tokens.border.thin : 0,
          borderColor: c.line,
          opacity: disabled ? tokens.opacity.disabled : pressed ? tokens.opacity.pressed : 1,
        },
        pressed && !disabled ? { transform: [{ scale: 0.94 }] } : null,
        style,
      ]}>
      {children}
      {badge != null && badge > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            paddingHorizontal: 4,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.bad,
          }}>
          <Text style={{ color: c.white, fontSize: 10, fontWeight: '800' }}>
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

/* ---------------------------------- Field ---------------------------------- */

export const Field = ({
  label,
  style,
  error,
  helper,
  ...props
}: { label: string; error?: string; helper?: string } & TextInputProps) => {
  const { c } = useTheme();
  const t = useT();
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space(6) }}>
      <Text style={{ ...typeScale.caption, fontWeight: '700', color: c.muted }}>{t(label)}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(8) }}>
        <TextInput
          autoCapitalize="none"
          {...props}
          accessibilityLabel={props.accessibilityLabel ?? t(label)}
          placeholderTextColor={c.muted}
          onFocus={e => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[
            {
              flex: 1,
              minHeight: tokens.touch,
              backgroundColor: c.soft,
              borderColor: error ? c.bad : focused ? c.pri : c.line,
              borderWidth: focused || error ? tokens.border.focus : tokens.border.thin,
              borderRadius: radius(14),
              paddingHorizontal: space(14),
              paddingVertical: space(12),
              fontSize: font(15),
              color: c.text,
            },
            style,
          ]}
          placeholder={props.placeholder ? t(props.placeholder) : undefined}
          secureTextEntry={props.secureTextEntry && !visible}
        />
        {props.secureTextEntry ? (
          <IconButton
            label={visible ? 'Hide password' : 'Show password'}
            variant="ghost"
            onPress={() => setVisible(v => !v)}>
            {visible ? (
              <EyeOff color={c.muted} size={tokens.size.icon} />
            ) : (
              <Eye color={c.muted} size={tokens.size.icon} />
            )}
          </IconButton>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ ...typeScale.caption, color: c.bad }}>
          {t(error)}
        </Text>
      ) : helper ? (
        <Text style={{ ...typeScale.caption, color: c.muted }}>{t(helper)}</Text>
      ) : null}
    </View>
  );
};

/* ------------------------------- Pills & chips ------------------------------ */

export const Pill = ({
  label,
  selected,
  onPress,
  icon,
  iconNode,
  count,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: string;
  iconNode?: React.ReactNode;
  count?: number;
}) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count != null ? `${t(label)}, ${count}` : t(label)}
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(6),
        borderRadius: radius(999),
        paddingHorizontal: space(14),
        paddingVertical: space(8),
        minHeight: tokens.touch,
        borderWidth: tokens.border.thin,
        backgroundColor: selected ? c.pri : c.surf,
        borderColor: selected ? c.pri : c.line,
        opacity: pressed ? tokens.opacity.pressed : 1,
      })}>
      {iconNode ?? (icon ? <Text style={{ fontSize: font(13) }}>{icon}</Text> : null)}
      <Text
        maxFontSizeMultiplier={tokens.maxFontScale}
        style={{ ...typeScale.buttonSmall, color: selected ? c.onPrimary : c.text }}>
        {t(label)}
      </Text>
      {count != null ? (
        <View
          style={{
            minWidth: 22,
            height: 22,
            borderRadius: 11,
            paddingHorizontal: 6,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: selected ? tint(c.white, '33') : c.soft,
          }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: selected ? c.onPrimary : c.muted }}>
            {count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export const PillRow = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(8) }}>{children}</View>
);

/** Non-interactive (or optionally tappable) small label, e.g. source badges. */
export const Chip = ({
  label,
  color,
  iconNode,
  onPress,
  selected,
}: {
  label: string;
  color?: string;
  iconNode?: React.ReactNode;
  onPress?: () => void;
  selected?: boolean;
}) => {
  const { c } = useTheme();
  const t = useT();
  const col = color ?? c.muted;
  const inner = (
    <>
      {iconNode}
      <Text
        maxFontSizeMultiplier={tokens.maxFontScale}
        style={{ flexShrink: 1, fontSize: font(12), lineHeight: font(16), fontWeight: '700', color: selected ? c.onPrimary : col }}>
        {t(label)}
      </Text>
    </>
  );
  const chipStyle: ViewStyle = {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(5),
    borderRadius: radius(999),
    borderWidth: tokens.border.thin,
    paddingHorizontal: space(10),
    paddingVertical: space(5),
    backgroundColor: selected ? col : tint(col, '1f'),
    borderColor: tint(col, '59'),
  };
  if (!onPress) return <View style={chipStyle}>{inner}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ selected: !!selected }}
      hitSlop={6}
      style={({ pressed }) => [chipStyle, { minHeight: 36, opacity: pressed ? tokens.opacity.pressed : 1 }]}>
      {inner}
    </Pressable>
  );
};

/* ------------------------------ Verdict badge ------------------------------ */

export const VerdictBadge = ({
  verdict,
  label,
  large,
}: {
  verdict: Verdict;
  /** Override text (e.g. backend verdict_label); defaults to the verdict. */
  label?: string;
  large?: boolean;
}) => {
  const { c } = useTheme();
  const t = useT();
  const col = verdictColor(c, verdict);
  const text = label ?? verdict;
  return (
    <View
      accessible
      accessibilityLabel={`Verdict: ${t(text)}`}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(6),
        borderRadius: radius(999),
        borderWidth: tokens.border.thin,
        paddingHorizontal: space(large ? 14 : 10),
        paddingVertical: space(large ? 8 : 5),
        backgroundColor: verdictSoft(c, verdict),
        borderColor: tint(col, '59'),
      }}>
      <VerdictIcon verdict={verdict} color={col} size={large ? 20 : 15} />
      <Text
        maxFontSizeMultiplier={tokens.maxFontScale}
        style={{ color: col, fontWeight: '800', fontSize: font(large ? 15 : 12), lineHeight: font(large ? 20 : 16) }}>
        {t(text)}
      </Text>
    </View>
  );
};

/* ----------------------------- Bar / Tile / Row ----------------------------- */

/**
 * Progress/probability bar. `value` is a percentage 0–100 and is clamped.
 * Pass `label` to expose it to screen readers as a progress bar; without a
 * label it is decorative (the caller shows the number as text).
 */
export const Bar = ({
  value,
  color,
  height = 8,
  label,
}: {
  value: number;
  color: string;
  height?: number;
  label?: string;
}) => {
  const { c } = useTheme();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.timing(anim, {
      toValue: clamped,
      duration: tokens.motion.slow,
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [anim, clamped]);
  return (
    <View
      accessible={!!label}
      accessibilityRole={label ? 'progressbar' : undefined}
      accessibilityLabel={label}
      accessibilityValue={label ? { min: 0, max: 100, now: Math.round(clamped) } : undefined}
      style={{ height: dimension(height), borderRadius: radius(9), backgroundColor: c.soft, overflow: 'hidden' }}>
      <Animated.View
        style={{
          width: anim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
          height: '100%',
          borderRadius: radius(9),
          backgroundColor: color,
        }}
      />
    </View>
  );
};

// Square tile used in lists: shows a number or glyph tinted with a colour.
export const Tile = ({
  text,
  color,
  size = 46,
}: {
  text: string;
  color: string;
  size?: number;
}) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: radius(14),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tint(color, '22'),
    }}>
    <Text style={{ color, fontWeight: '800', fontSize: size > 50 ? 22 : 14 }}>{text}</Text>
  </View>
);

export const Row = ({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(12) }, style]}>{children}</View>
);

export const Divider = ({ label }: { label?: string }) => {
  const { c } = useTheme();
  if (!label) return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(10) }}>
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
      <Eyebrow>{label}</Eyebrow>
      <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
    </View>
  );
};

/* --------------------------- Skeleton / states ------------------------------ */

/** Pulsing placeholder block. Decorative; wrap groups with a loading label. */
export const Skeleton = ({
  width = '100%',
  height = 16,
  radius: r = tokens.radius.sm,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) => {
  const { c } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: tokens.motion.pulse, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: tokens.motion.pulse, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: r, backgroundColor: c.skeleton, opacity }, style]}
    />
  );
};

/** A few skeleton lines shaped like a list row / headline. */
export const SkeletonRows = ({ rows = 3 }: { rows?: number }) => (
  <View accessible accessibilityLabel="Loading" style={{ gap: space(14) }}>
    {Array.from({ length: rows }, (_, i) => (
      <View key={i} style={{ gap: space(7) }}>
        <Skeleton height={15} width={i % 2 ? '82%' : '94%'} />
        <Skeleton height={12} width="45%" />
      </View>
    ))}
  </View>
);

export const EmptyState = ({
  title,
  message,
  iconNode,
  actionTitle,
  onAction,
}: {
  title: string;
  message?: string;
  iconNode?: React.ReactNode;
  actionTitle?: string;
  onAction?: () => void;
}) => {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space(10), paddingVertical: space(18), paddingHorizontal: space(8) }}>
      {iconNode ? (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.soft,
          }}>
          {iconNode}
        </View>
      ) : null}
      <Body style={{ ...typeScale.h3, textAlign: 'center' }}>{title}</Body>
      {message ? (
        <Body muted style={{ textAlign: 'center', ...typeScale.bodySmall }}>
          {message}
        </Body>
      ) : null}
      {actionTitle && onAction ? (
        <Btn title={actionTitle} variant="secondary" onPress={onAction} style={{ marginTop: space(4) }} />
      ) : null}
    </View>
  );
};

export const ErrorState = ({
  title = 'Something went wrong',
  message,
  onRetry,
  retryTitle = 'Retry',
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryTitle?: string;
}) => {
  const { c } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ alignItems: 'center', gap: space(10), paddingVertical: space(18), paddingHorizontal: space(8) }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.dangerSoft,
        }}>
        <WifiOff color={c.bad} size={26} />
      </View>
      <Body style={{ ...typeScale.h3, textAlign: 'center' }}>{title}</Body>
      {message ? (
        <Body muted style={{ textAlign: 'center', ...typeScale.bodySmall }}>
          {message}
        </Body>
      ) : null}
      {onRetry ? <Btn title={retryTitle} variant="secondary" onPress={onRetry} style={{ marginTop: space(4) }} /> : null}
    </View>
  );
};

/* ---------------------------------- Banner --------------------------------- */

export type BannerTone = 'info' | 'success' | 'warning' | 'error';

/** Inline banner/toast-style message with optional action and dismiss. */
export const Banner = ({
  tone = 'info',
  title,
  message,
  actionTitle,
  onAction,
  onDismiss,
}: {
  tone?: BannerTone;
  title?: string;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}) => {
  const { c } = useTheme();
  const t = useT();
  const color = tone === 'error' ? c.bad : tone === 'warning' ? c.warn : tone === 'success' ? c.ok : c.info;
  const bg = tone === 'error' ? c.dangerSoft : tone === 'warning' ? c.warningSoft : tone === 'success' ? c.successSoft : c.infoSoft;
  const Icon = tone === 'error' || tone === 'warning' ? TriangleAlert : tone === 'success' ? Check : Info;
  return (
    <View
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={{
        flexDirection: 'row',
        gap: space(10),
        backgroundColor: bg,
        borderWidth: tokens.border.thin,
        borderColor: tint(color, '59'),
        borderRadius: tokens.radius.md,
        padding: tokens.spacing.regular,
      }}>
      <Icon color={color} size={tokens.size.icon} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: space(3) }}>
        {title ? <Body style={{ ...typeScale.bodyStrong, color }}>{title}</Body> : null}
        <Body style={typeScale.bodySmall}>{message}</Body>
        {actionTitle && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={t(actionTitle)}
            hitSlop={8}
            style={({ pressed }) => ({
              alignSelf: 'flex-start',
              minHeight: 36,
              justifyContent: 'center',
              opacity: pressed ? tokens.opacity.pressed : 1,
            })}>
            <Text style={{ ...typeScale.buttonSmall, color }}>{t(actionTitle)}</Text>
          </Pressable>
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={t('Dismiss')}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? tokens.opacity.pressed : 1, padding: 2 })}>
          <X color={color} size={tokens.size.iconSmall} />
        </Pressable>
      ) : null}
    </View>
  );
};

/* ------------------------------ Progress steps ------------------------------ */

/**
 * Vertical staged progress. `current` is the in-progress step index;
 * steps before it are done, steps after are upcoming. Callers must label
 * timed advancement honestly (it is an indication, not live telemetry).
 */
export const ProgressSteps = ({
  steps,
  current,
  caption,
}: {
  steps: string[];
  current: number;
  caption?: string;
}) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <View
      accessible
      accessibilityLabel={`${t('Progress')}: ${steps[Math.min(current, steps.length - 1)] ?? ''}`}
      style={{ gap: space(4) }}>
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <View key={step} style={{ flexDirection: 'row', gap: space(12) }}>
            <View style={{ alignItems: 'center' }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? c.ok : active ? c.pri : c.soft,
                  borderWidth: tokens.border.thin,
                  borderColor: done ? c.ok : active ? c.pri : c.line,
                }}>
                {done ? (
                  <Check color={c.white} size={15} strokeWidth={3} />
                ) : active ? (
                  <ActivityIndicator color={c.onPrimary} size="small" />
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: c.muted }}>{i + 1}</Text>
                )}
              </View>
              {i < steps.length - 1 ? (
                <View style={{ width: 2, flex: 1, minHeight: 14, backgroundColor: done ? c.ok : c.line }} />
              ) : null}
            </View>
            <Body
              muted={!active && !done}
              style={{
                flex: 1,
                paddingTop: 3,
                paddingBottom: space(12),
                fontWeight: active ? '800' : done ? '600' : '400',
                ...(active ? { color: c.text } : null),
              }}>
              {step}
            </Body>
          </View>
        );
      })}
      {caption ? (
        <Body muted style={typeScale.caption}>
          {caption}
        </Body>
      ) : null}
    </View>
  );
};

/* ---------------------------- Segmented control ----------------------------- */

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string; iconNode?: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const { c, isDark } = useTheme();
  const t = useT();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        gap: space(4),
        padding: space(4),
        borderRadius: tokens.radius.md,
        backgroundColor: c.soft,
        borderWidth: tokens.border.thin,
        borderColor: c.line,
        opacity: disabled ? tokens.opacity.disabled : 1,
      }}>
      {options.map(opt => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            disabled={disabled}
            onPress={() => onChange(opt.value)}
            accessibilityRole="tab"
            accessibilityLabel={t(opt.label)}
            accessibilityState={{ selected, disabled: !!disabled }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: tokens.touch,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: space(6),
              borderRadius: tokens.radius.sm + 2,
              backgroundColor: selected ? c.surfaceElevated : 'transparent',
              borderWidth: tokens.border.thin,
              borderColor: selected ? c.line : 'transparent',
              ...(selected && !isDark ? elevation.sm : elevation.none),
              opacity: pressed ? tokens.opacity.pressed : 1,
            })}>
            {opt.iconNode}
            <Text
              maxFontSizeMultiplier={tokens.maxFontScale}
              style={{ ...typeScale.buttonSmall, color: selected ? c.pri : c.muted }}>
              {t(opt.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const sharedStyles = StyleSheet.create({
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(9),
    paddingHorizontal: space(16),
  },
  primaryButton: {
    minHeight: dimension(56),
    paddingVertical: space(10),
    borderRadius: radius(18),
    overflow: 'hidden',
  },
  secondaryButton: {
    minHeight: tokens.touch,
    paddingVertical: space(10),
    borderRadius: radius(16),
  },
});
