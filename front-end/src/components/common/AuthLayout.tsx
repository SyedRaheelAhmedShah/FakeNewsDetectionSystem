import React from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShieldCheck } from 'lucide-react-native';
import { appConfig } from '../../config/app';
import { USE_MOCK } from '../../config/index';
import { useT } from '../../hooks/useT';
import { brandColors, dimension, radius, tokens } from '../../theme/tokens';
import { tint, useTheme } from '../../theme/index';
import { useResponsive } from '../../utils/responsive';
import { Body, H1 } from './ui';

export function BrandMark({ size = tokens.size.brand, onDark }: { size?: number; onDark?: boolean }) {
  const { c } = useTheme();
  const box = dimension(size);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: box,
        height: box,
        borderRadius: radius(tokens.radius.lg),
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: onDark ? brandColors.glass : tint(c.pri2, '22'),
        borderWidth: onDark ? tokens.border.thin : 0,
        borderColor: brandColors.glassBorder,
      }}
    >
      <ShieldCheck size={box * tokens.size.glyphRatio} color={onDark ? brandColors.onPrimary : c.pri} />
    </View>
  );
}

interface Props {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Show the brand mark above the title (single-pane layouts). */
  brand?: boolean;
  /** Content rendered below the form (links, legal text …). */
  footer?: React.ReactNode;
}

/**
 * Shared shell for every auth screen.
 * - Phones / portrait tablets: one scrolling column, centred and width-capped.
 * - Landscape tablets and phones: brand pane on the side, form on the other.
 */
export default function AuthLayout({ title, subtitle, children, brand, footer }: Props) {
  const { c } = useTheme();
  const t = useT();
  const { isTwoPane, formMaxWidth, gutter } = useResponsive();
  const insets = useSafeAreaInsets();

  const form = (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        flexGrow: 1,
        width: '100%',
        maxWidth: formMaxWidth + gutter * 2,
        alignSelf: 'center',
        justifyContent: isTwoPane ? 'center' : 'flex-start',
        paddingHorizontal: gutter,
        paddingTop: brand && !isTwoPane ? insets.top + tokens.spacing.section : tokens.spacing.lg,
        paddingBottom: insets.bottom + tokens.spacing.lg,
        gap: tokens.spacing.roomy,
      }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {brand && !isTwoPane ? <BrandMark /> : null}
      {USE_MOCK ? <Body muted>Development preview — no real account authentication.</Body> : null}
      <H1>{title}</H1>
      {subtitle ? <Body muted>{subtitle}</Body> : null}
      <View style={{ gap: tokens.spacing.roomy, marginTop: tokens.spacing.compact }}>{children}</View>
      {footer}
    </ScrollView>
  );

  if (!isTwoPane) return <View style={{ flex: 1, backgroundColor: c.bg }}>{form}</View>;

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      <View
        style={{
          flex: 4,
          alignItems: 'center',
          justifyContent: 'center',
          gap: tokens.spacing.regular,
          padding: gutter,
          paddingLeft: gutter + insets.left,
          backgroundColor: brandColors.primary,
        }}
      >
        <BrandMark size={tokens.size.brandLarge} onDark />
        <Text maxFontSizeMultiplier={tokens.maxFontScale} style={{ color: brandColors.onPrimary, fontSize: tokens.type.display, fontWeight: '800', letterSpacing: tokens.tracking.tight }}>
          {appConfig.name}
        </Text>
        <Text maxFontSizeMultiplier={tokens.maxFontScale} style={{ color: brandColors.onPrimaryMuted, fontSize: tokens.type.body, textAlign: 'center' }}>
          {t(appConfig.tagline)}
        </Text>
      </View>
      <View style={{ flex: 5, paddingRight: insets.right }}>{form}</View>
    </View>
  );
}
