import React, { forwardRef, useState } from 'react';
import { Pressable, StyleProp, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { tokens, useTheme } from '../../theme';
import { dimension, radius } from '../../theme/tokens';
import { useT } from '../../hooks/useT';

export type FieldKind = 'text' | 'name' | 'email' | 'username' | 'password' | 'newPassword';

/** Platform autofill / keyboard hints per kind, so screens never repeat them. */
const PRESETS: Record<FieldKind, TextInputProps> = {
  text: {},
  name: { autoCapitalize: 'words', autoComplete: 'name', textContentType: 'name' },
  email: {
    keyboardType: 'email-address',
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    autoComplete: 'email',
    textContentType: 'emailAddress',
  },
  username: {
    keyboardType: 'email-address',
    autoCapitalize: 'none', autoCorrect: false, spellCheck: false,
    autoComplete: 'username', textContentType: 'username', importantForAutofill: 'yes',
  },
  password: {
    secureTextEntry: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    importantForAutofill: 'yes',
    autoComplete: 'current-password',
    textContentType: 'password',
  },
  newPassword: {
    secureTextEntry: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    spellCheck: false,
    importantForAutofill: 'yes',
    autoComplete: 'new-password',
    textContentType: 'newPassword',
  },
};

export interface FormFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  kind?: FieldKind;
  error?: string;
  helper?: string;
  icon?: LucideIcon;
  containerStyle?: StyleProp<ViewStyle>;
  /** Rendered under the input, above the message (e.g. a strength meter). */
  footer?: React.ReactNode;
}

const FormField = forwardRef<React.ElementRef<typeof TextInput>, FormFieldProps>(function FormField(
  { label, kind = 'text', error, helper, icon: Icon, containerStyle, footer, editable = true, onFocus, onBlur, ...rest },
  ref,
) {
  const { c } = useTheme();
  const t = useT();
  const preset = PRESETS[kind];
  const isSecret = !!preset.secureTextEntry;
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);

  const borderColor = error ? c.bad : focused ? c.pri : c.line;
  const message = error ?? helper;
  const accessibleLabel = error ? `${t(label)}. ${t(error)}` : t(label);

  return (
    <View style={[{ gap: tokens.spacing.compact }, containerStyle]}>
      <Text maxFontSizeMultiplier={tokens.maxFontScale} style={{ fontSize: tokens.type.small, fontWeight: '700', color: c.muted }}>
        {t(label)}
      </Text>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: dimension(tokens.touch),
          paddingHorizontal: tokens.spacing.roomy,
          gap: tokens.spacing.sm,
          backgroundColor: c.soft,
          borderColor,
          borderWidth: focused || error ? tokens.border.focus : tokens.border.thin,
          borderRadius: radius(tokens.radius.md),
          opacity: editable ? 1 : tokens.opacity.disabled,
        }}
      >
        {Icon ? <Icon color={focused ? c.pri : c.muted} size={tokens.size.icon} /> : null}
        <TextInput
          ref={ref}
          editable={editable}
          accessibilityLabel={accessibleLabel}
          maxFontSizeMultiplier={tokens.maxFontScale}
          placeholderTextColor={c.muted}
          selectionColor={c.pri}
          {...preset}
          {...rest}
          placeholder={rest.placeholder ? t(rest.placeholder) : undefined}
          secureTextEntry={isSecret && !revealed}
          onFocus={e => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={{ flex: 1, minWidth: 0, paddingVertical: tokens.spacing.regular, fontSize: tokens.type.subtitle, color: c.text }}
        />
        {isSecret ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(revealed ? 'Hide password' : 'Show password')}
            onPress={() => setRevealed(v => !v)}
            hitSlop={tokens.spacing.sm}
            style={{ minWidth: dimension(tokens.touch) / 1.5, minHeight: dimension(tokens.touch), alignItems: 'center', justifyContent: 'center' }}
          >
            {revealed ? <EyeOff color={c.muted} size={tokens.size.icon} /> : <Eye color={c.muted} size={tokens.size.icon} />}
          </Pressable>
        ) : null}
      </View>

      {footer}

      {message ? (
        <Text
          accessibilityRole={error ? 'alert' : undefined}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          maxFontSizeMultiplier={tokens.maxFontScale}
          style={{ fontSize: tokens.type.small, color: error ? c.bad : c.muted }}
        >
          {t(message)}
        </Text>
      ) : null}
    </View>
  );
});

export default FormField;
