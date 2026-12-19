import { brandColors } from './tokens';
export { tokens, space, radius, font, dimension, brandColors } from './tokens';
import { useColorScheme } from 'react-native';
import { useAppSelector } from '../store/hooks';
import { Verdict } from '../types/index';

const base: {pri:string;pri2:string;ok:string;warn:string;bad:string;white:string} = { pri: brandColors.primary, pri2: brandColors.secondary, ok: '#10b981', warn: '#f59e0b', bad: '#f43f5e', white: '#ffffff' };
export const light = { ...base, ok:'#047857', warn:'#b45309', bad:'#be123c', bg: '#f6f8fc', surf: '#ffffff', text: '#0f172a', muted: '#475569', line: '#e6eaf2', soft: '#eef2f9' };
export const dark: typeof light = { ...base, bg: '#0b1120', surf: '#131c31', text: '#e8edf7', muted: '#94a3b8', line: '#243049', soft: '#1a2540' };
export type Palette = typeof light;

export const useTheme = () => {
  const theme = useAppSelector(s => s.settings.theme);
  const system = useColorScheme();
  const isDark = theme === 'dark' || (theme === 'system' && system === 'dark');
  return { c: isDark ? dark : light, isDark };
};
export const verdictColor = (c: Palette, v: Verdict) => (v === 'Verified' ? c.ok : v === 'Misleading' ? c.warn : v === 'Unverified' ? c.muted : c.bad);
export const verdictGlyph = (v: Verdict) => (v === 'Verified' ? '✓' : v === 'Misleading' ? '⚠' : v === 'Unverified' ? '?' : '✕');
export const tint = (hex: string, alpha = '22') => hex + alpha; // hex like #10b981 + alpha
export const headerBg = (isDark: boolean) => (isDark ? brandColors.headerDark : brandColors.headerLight);

