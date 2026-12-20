import { useColorScheme } from 'react-native';
import { brandColors } from './tokens';
import { useAppSelector } from '../store/hooks';
import type { EvidenceRelation, Verdict } from '../types/index';

export {
  tokens,
  typeScale,
  elevation,
  space,
  radius,
  font,
  dimension,
  brandColors,
} from './tokens';

/**
 * Palette. The original fields (pri, pri2, ok, warn, bad, white, bg, surf,
 * text, muted, line, soft) are unchanged in meaning so existing screens keep
 * working; the rest are additive surface/semantic variants. Both themes are
 * typed as `Palette`, so they always define exactly the same fields.
 *
 * Verdict semantics are deliberately three-way and honest:
 *  - likelyReal  → green   ("Likely Real", evidence supports the claim)
 *  - likelyFalse → red     ("Likely False", evidence contradicts the claim)
 *  - unverified  → amber   ("Unverified", insufficient/conflicting evidence;
 *                           a legitimate result, never styled as an error)
 * Legacy local verdicts map onto ok/warn (Verified/Misleading).
 */
export interface Palette {
  pri: string;
  pri2: string;
  ok: string;
  warn: string;
  bad: string;
  white: string;
  bg: string;
  surf: string;
  text: string;
  muted: string;
  line: string;
  soft: string;
  surfaceElevated: string;
  surfaceMuted: string;
  surfaceInverse: string;
  borderStrong: string;
  overlay: string;
  skeleton: string;
  onPrimary: string;
  onSurfaceInverse: string;
  primarySoft: string;
  successSoft: string;
  dangerSoft: string;
  warningSoft: string;
  infoSoft: string;
  info: string;
  likelyReal: string;
  likelyRealSoft: string;
  likelyFalse: string;
  likelyFalseSoft: string;
  unverified: string;
  unverifiedSoft: string;
}

export const light: Palette = {
  pri: brandColors.primary,
  pri2: brandColors.secondary,
  ok: '#047857',
  warn: '#b45309',
  bad: '#be123c',
  white: '#ffffff',
  bg: '#f6f8fc',
  surf: '#ffffff',
  text: '#0f172a',
  muted: '#475569',
  line: '#e6eaf2',
  soft: '#eef2f9',
  // Surfaces & borders
  surfaceElevated: '#ffffff',
  surfaceMuted: '#eef2f9',
  surfaceInverse: '#0f172a',
  borderStrong: '#cbd5e1',
  overlay: 'rgba(15,23,42,0.45)',
  skeleton: '#e2e8f0',
  onPrimary: '#ffffff',
  onSurfaceInverse: '#f8fafc',
  // Semantic soft fills (badge/banner backgrounds) + strong foregrounds
  primarySoft: '#e0e7ff',
  successSoft: '#d1fae5',
  dangerSoft: '#ffe4e6',
  warningSoft: '#fef3c7',
  infoSoft: '#dbeafe',
  info: '#1d4ed8',
  // Verdict semantics
  likelyReal: '#047857',
  likelyRealSoft: '#d1fae5',
  likelyFalse: '#b91c1c',
  likelyFalseSoft: '#fee2e2',
  unverified: '#b45309',
  unverifiedSoft: '#fef3c7',
};

export const dark: Palette = {
  pri: brandColors.secondary,
  pri2: brandColors.accent,
  ok: '#34d399',
  warn: '#fbbf24',
  bad: '#fb7185',
  white: '#ffffff',
  bg: '#0b1120',
  surf: '#131c31',
  text: '#e8edf7',
  muted: '#94a3b8',
  line: '#243049',
  soft: '#1a2540',
  surfaceElevated: '#1a2540',
  surfaceMuted: '#16203a',
  surfaceInverse: '#e8edf7',
  borderStrong: '#33456b',
  overlay: 'rgba(2,6,23,0.65)',
  skeleton: '#243049',
  onPrimary: '#ffffff',
  onSurfaceInverse: '#0b1120',
  primarySoft: '#2e2a63',
  successSoft: '#0b3b2e',
  dangerSoft: '#4c1120',
  warningSoft: '#453008',
  infoSoft: '#172f5c',
  info: '#93c5fd',
  likelyReal: '#34d399',
  likelyRealSoft: '#0b3b2e',
  likelyFalse: '#f87171',
  likelyFalseSoft: '#451a1a',
  unverified: '#fbbf24',
  unverifiedSoft: '#453008',
};

export const useTheme = () => {
  const theme = useAppSelector(s => s.settings.theme);
  const system = useColorScheme();
  const isDark = theme === 'dark' || (theme === 'system' && system === 'dark');
  return { c: isDark ? dark : light, isDark };
};

export const verdictColor = (c: Palette, v: Verdict): string => {
  switch (v) {
    case 'Likely Real':
      return c.likelyReal;
    case 'Likely False':
      return c.likelyFalse;
    case 'Unverified':
      return c.unverified;
    case 'Verified': // legacy local records only
      return c.ok;
    case 'Misleading': // legacy local records only
      return c.warn;
    default:
      return c.muted;
  }
};

/** Soft background fill paired with verdictColor, for badges and hero cards. */
export const verdictSoft = (c: Palette, v: Verdict): string => {
  switch (v) {
    case 'Likely Real':
    case 'Verified':
      return c.likelyRealSoft;
    case 'Likely False':
      return c.likelyFalseSoft;
    case 'Unverified':
    case 'Misleading':
      return c.unverifiedSoft;
    default:
      return c.soft;
  }
};

export const verdictGlyph = (v: Verdict): string => {
  switch (v) {
    case 'Likely Real':
    case 'Verified':
      return '✓';
    case 'Likely False':
      return '✕';
    case 'Misleading':
      return '⚠';
    case 'Unverified':
    default:
      return '?';
  }
};

/** Evidence relation colours: supports=green, contradicts=red, neutral=grey. */
export const relationColor = (c: Palette, r: EvidenceRelation): string =>
  r === 'SUPPORTS' ? c.likelyReal : r === 'CONTRADICTS' ? c.likelyFalse : c.muted;

export const relationSoft = (c: Palette, r: EvidenceRelation): string =>
  r === 'SUPPORTS' ? c.likelyRealSoft : r === 'CONTRADICTS' ? c.likelyFalseSoft : c.soft;

/** Append an alpha byte to a #rrggbb colour; non-hex input is returned as-is. */
export const tint = (hex: string, alpha = '22'): string =>
  /^#[0-9a-fA-F]{6}$/.test(hex) ? hex + alpha : hex;

export const headerBg = (isDark: boolean) =>
  isDark ? brandColors.headerDark : brandColors.headerLight;
