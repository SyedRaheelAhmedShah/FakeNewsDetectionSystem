import React from 'react';
import {View} from 'react-native';
import {Body, Card, Row} from './ui';
import {tokens, useTheme} from '../../theme';
import {useT} from '../../hooks/useT';

export function SectionCard({title, children}: {title: string; children: React.ReactNode}) {
  return (
    <Card style={{gap: tokens.spacing.regular}}>
      <Body style={{fontSize: tokens.type.subtitle, fontWeight: '700'}}>{title}</Body>
      {children}
    </Card>
  );
}

/** Inline message with a coloured edge; errors are announced to screen readers. */
export function Notice({message, tone = 'info'}: {message: string; tone?: 'info' | 'warning' | 'error'}) {
  const {c} = useTheme();
  const t = useT();
  const color = tone === 'error' ? c.bad : tone === 'warning' ? c.warn : c.pri;
  return (
    <View
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'none'}
      style={{backgroundColor: c.soft, borderLeftWidth: tokens.spacing.xs, borderLeftColor: color, borderRadius: tokens.radius.sm, padding: tokens.spacing.regular}}>
      <Body>{t(message)}</Body>
    </View>
  );
}

export function StatTile({label, value, color}: {label: string; value: number; color: string}) {
  const {c} = useTheme();
  return (
    <View style={{flexGrow: 1, flexBasis: '45%', backgroundColor: c.soft, borderRadius: tokens.radius.md, padding: tokens.spacing.regular}}>
      <Body style={{color, fontSize: tokens.type.title, lineHeight: tokens.type.title * 1.3, fontWeight: '800'}}>{value}</Body>
      <Body muted>{label}</Body>
    </View>
  );
}

export function StatGrid({children}: {children: React.ReactNode}) {
  return <Row style={{flexWrap: 'wrap', gap: tokens.spacing.sm}}>{children}</Row>;
}
