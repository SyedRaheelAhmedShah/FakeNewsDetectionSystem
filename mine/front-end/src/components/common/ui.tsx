import { brandColors, dimension, font, radius, space } from '../../theme/tokens';
import React, {useState} from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  ScrollView,
  StyleProp,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { tokens, tint, useTheme, verdictColor, verdictGlyph } from '../../theme/index';
import { useResponsive } from '../../utils/responsive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {useT} from '../../hooks/useT';
import GradientFill from './Gradient';
import { Verdict } from '../../types/index';

export const Screen = ({
  children,
  bottom = 120,
}: {
  children: React.ReactNode;
  bottom?: number;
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
        padding: tokens.spacing.md,
        paddingBottom: bottom + insets.bottom,
        gap: space(14),
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
};

export const Card = ({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const { c } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: c.surf,
          borderColor: c.line,
          borderWidth: 1,
          borderRadius: tokens.radius.lg,
          padding: tokens.spacing.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

export const Eyebrow = ({ children }: { children: React.ReactNode }) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Text
      style={{
        fontSize: tokens.type.caption,
        fontWeight: '700',
        letterSpacing: 1,
        textTransform: 'uppercase',
        color: c.muted,
      }}
    >
      {typeof children === 'string' ? t(children) : children}
    </Text>
  );
};

export const H1 = ({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <Text
      accessibilityRole="header"
      style={[
        {
          fontSize: font(27),
          lineHeight: font(32),
          fontWeight: '800',
          letterSpacing: -0.6,
          color: c.text,
        },
        style,
      ]}
    >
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
      style={[
        { fontSize: tokens.type.body, lineHeight: font(20), color: muted ? c.muted : c.text },
        style,
      ]}
    >
      {typeof children === 'string' ? t(children) : children}
    </Text>
  );
};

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
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: Variant;
  icon?: string;
  iconNode?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const { c } = useTheme();
  const t = useT();
  const primary = variant === 'primary';
  const color = primary ? c.white : variant === 'danger' ? c.bad : c.text;
  const a11y = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: title,
    accessibilityState: { disabled: !!(disabled || loading) },
  };
  const content = (
    <>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        iconNode ?? (icon ? <Text style={{ fontSize: font(16) }}>{icon}</Text> : null)
      )}
      <Text
        style={{
          color,
          flexShrink: 1,
          textAlign: 'center',
          fontWeight: '800',
          fontSize: font(primary ? 16 : 13.5),
        }}
      >
        {t(title)}
      </Text>
    </>
  );
  const row = sharedStyles.buttonRow;

  if (primary) {
    return (
      <View
        style={[
          {
            borderRadius: radius(18),
            backgroundColor: c.pri,
            opacity: disabled ? 0.55 : 1,
            shadowColor: c.pri,
            shadowOpacity: 0.4,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: dimension(8) },
            elevation: 6,
          },
          style,
        ]}
      >
        <TouchableOpacity
          onPress={onPress}
          disabled={disabled || loading}
          activeOpacity={0.88}
          {...a11y}
          style={[row, sharedStyles.primaryButton]}
        >
          <GradientFill from={c.pri} to={brandColors.gradientEnd} />
          {content}
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      {...a11y}
      style={[row, sharedStyles.secondaryButton, {opacity: disabled ? 0.5 : 1, backgroundColor: variant === "ghost" ? "transparent" : c.surf, borderWidth: variant === "ghost" ? 0 : 1, borderColor: c.line}, style]}
    >
      {content}
    </TouchableOpacity>
  );
};

export const Field = ({
  label,
  style,
  error,
  ...props
}: { label: string; error?: string } & TextInputProps) => {
  const { c } = useTheme();
  const t = useT();
  const [visible,setVisible]=useState(false);
  return (
    <View style={{ gap: space(6) }}>
      <Text style={{ fontSize: font(12), fontWeight: '700', color: c.muted }}>
        {t(label)}
      </Text>
      <TextInput
        accessibilityLabel={t(label)}
        autoCapitalize="none"
        placeholderTextColor={c.muted}
        style={[
          {
            backgroundColor: c.soft,
            borderColor: error ? c.bad : c.line,
            borderWidth: 1,
            borderRadius: radius(14),
            paddingHorizontal: space(14),
            paddingVertical: space(12),
            fontSize: font(15),
            color: c.text,
          },
          style,
        ]}
        {...props}
        placeholder={props.placeholder ? t(props.placeholder) : undefined}
        secureTextEntry={props.secureTextEntry && !visible}
      />
      {props.secureTextEntry && <TouchableOpacity accessibilityRole="button" onPress={()=>setVisible(v=>!v)} style={{minHeight:dimension(44),justifyContent:"center"}}><Text style={{color:c.pri}}>{t(visible?"Hide password":"Show password")}</Text></TouchableOpacity>}
      {error && <Text accessibilityLiveRegion="polite" style={{color:c.bad}}>{t(error)}</Text>}
    </View>
  );
};

export const Pill = ({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: string;
}) => {
  const { c } = useTheme();
  const t = useT();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(6),
        borderRadius: radius(999),
        paddingHorizontal: space(13),
        paddingVertical: space(8),
        minHeight:dimension(44),
        borderWidth: 1,
        backgroundColor: selected ? c.pri : c.surf,
        borderColor: selected ? c.pri : c.line,
      }}
    >
      {icon ? <Text style={{ fontSize: font(13) }}>{icon}</Text> : null}
      <Text
        style={{
          fontSize: 12.5,
          fontWeight: '700',
          color: selected ? c.white : c.text,
        }}
      >
        {t(label)}
      </Text>
    </TouchableOpacity>
  );
};

export const PillRow = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(8) }}>
    {children}
  </View>
);

export const VerdictBadge = ({ verdict }: { verdict: Verdict }) => {
  const { c } = useTheme();
  const t = useT();
  const col = verdictColor(c, verdict);
  return (
    <View
      accessibilityLabel={`Verdict ${t(verdict)}`}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(5),
        borderRadius: radius(999),
        borderWidth: 1,
        paddingHorizontal: space(10),
        paddingVertical: space(4),
        backgroundColor: tint(col, '22'),
        borderColor: tint(col, '59'),
      }}
    >
      <Text style={{ color: col, fontWeight: '800', fontSize: font(12) }}>
        {verdictGlyph(verdict)}
      </Text>
      <Text style={{ color: col, fontWeight: '700', fontSize: font(12) }}>
        {t(verdict)}
      </Text>
    </View>
  );
};

export const Bar = ({ value, color }: { value: number; color: string }) => {
  const { c } = useTheme();
  return (
    <View
      style={{
        height: dimension(7),
        borderRadius: radius(9),
        backgroundColor: c.soft,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: `${value}%`,
          height: '100%',
          borderRadius: radius(9),
          backgroundColor: color,
        }}
      />
    </View>
  );
};

// Square tile used in lists: shows a number or glyph tinted with a colour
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
    }}
  >
    <Text style={{ color, fontWeight: '800', fontSize: size > 50 ? 22 : 14 }}>
      {text}
    </Text>
  </View>
);

export const Row = ({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <View
    style={[{ flexDirection: 'row', alignItems: 'center', gap: space(12) }, style]}
  >
    {children}
  </View>
);

const sharedStyles = StyleSheet.create({buttonRow:{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:space(9),paddingHorizontal:space(16)},primaryButton:{minHeight:dimension(56),paddingVertical:space(10),borderRadius:radius(18),overflow:"hidden"},secondaryButton:{minHeight:dimension(48),paddingVertical:space(10),borderRadius:radius(16)}});
