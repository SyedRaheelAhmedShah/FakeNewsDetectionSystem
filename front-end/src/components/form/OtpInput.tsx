import React, { forwardRef, useState } from 'react';
import { LayoutChangeEvent, Text, TextInput, View } from 'react-native';
import { tokens, useTheme } from '../../theme';
import { dimension, radius } from '../../theme/tokens';
import { useT } from '../../hooks/useT';

interface Props {
  value: string;
  onChange: (value: string) => void;
  length: number;
  label: string;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onBlur?: () => void;
  /** Called once when the last digit is entered or pasted. */
  onComplete?: (code: string) => void;
}

/**
 * One real TextInput (so SMS autofill, paste and a11y work) overlaid on visual cells.
 * Cell size is computed from the measured width, so any screen size fits `length` digits.
 */
const OtpInput = forwardRef<React.ElementRef<typeof TextInput>, Props>(function OtpInput(
  { value, onChange, length, label, error, disabled, autoFocus, onBlur, onComplete },
  ref,
) {
  const { c } = useTheme();
  const t = useT();
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState(false);

  const gap = tokens.spacing.sm;
  const maxCell = dimension(tokens.size.otpCell);
  const cell = width > 0 ? Math.min(maxCell, Math.floor((width - gap * (length - 1)) / length)) : maxCell;
  const activeIndex = Math.min(value.length, length - 1);

  const handleChange = (text: string) => {
    const next = text.replace(/\D/g, '').slice(0, length);
    if (next === value) return;
    onChange(next);
    if (next.length === length) onComplete?.(next);
  };

  return (
    <View style={{ gap: tokens.spacing.compact }}>
      <Text maxFontSizeMultiplier={tokens.maxFontScale} style={{ fontSize: tokens.type.small, fontWeight: '700', color: c.muted }}>
        {t(label)}
      </Text>

      <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: cell }}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', justifyContent: 'center', gap }}>
          {Array.from({ length }, (_, i) => {
            const active = focused && i === activeIndex;
            return (
              <View
                key={i}
                style={{
                  width: cell,
                  height: cell,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.soft,
                  borderRadius: radius(tokens.radius.md),
                  borderWidth: active || error ? tokens.border.focus : tokens.border.thin,
                  borderColor: error ? c.bad : active ? c.pri : c.line,
                }}
              >
                <Text style={{ fontSize: Math.max(tokens.type.subtitle, cell * tokens.size.otpDigitRatio), fontWeight: '700', color: c.text }}>{value[i] ?? ''}</Text>
              </View>
            );
          })}
        </View>

        <TextInput
          ref={ref}
          value={value}
          onChangeText={handleChange}
          editable={!disabled}
          autoFocus={autoFocus}
          maxLength={length}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          caretHidden
          accessibilityLabel={error ? `${t(label)}. ${t(error)}` : t(label)}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: tokens.opacity.hidden, fontSize: tokens.type.subtitle }}
        />
      </View>

      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" maxFontSizeMultiplier={tokens.maxFontScale} style={{ fontSize: tokens.type.small, color: c.bad }}>
          {t(error)}
        </Text>
      ) : null}
    </View>
  );
});

export default OtpInput;
