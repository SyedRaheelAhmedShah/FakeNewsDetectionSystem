import React from 'react';
import {
  Bookmark,
  CircleHelp,
  Menu,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react-native';
import { brandColors, dimension, tokens } from '../../theme/tokens';
import type { EvidenceRelation, Verdict } from '../../types';

/**
 * Icon set backed by lucide-react-native (already a dependency). The original
 * MenuIcon / BookmarkIcon / ShieldCheckIcon exports keep their names and
 * `color` prop so existing callers are untouched; verdict/relation icons are
 * additive.
 */

export const MenuIcon = ({ color = '#fff', size }: { color?: string; size?: number }) => (
  <Menu color={color} size={size ?? dimension(22)} strokeWidth={tokens.stroke.regular} />
);

export const BookmarkIcon = ({
  color = brandColors.pale,
  size,
  filled,
}: {
  color?: string;
  size?: number;
  filled?: boolean;
}) => (
  <Bookmark
    color={color}
    size={size ?? dimension(20)}
    strokeWidth={tokens.stroke.regular}
    fill={filled ? color : 'transparent'}
  />
);

export const ShieldCheckIcon = ({ color = '#fff', size }: { color?: string; size?: number }) => (
  <ShieldCheck color={color} size={size ?? dimension(20)} strokeWidth={tokens.stroke.regular} />
);

const VERDICT_ICONS: Record<Verdict, LucideIcon> = {
  'Likely Real': ShieldCheck,
  Verified: ShieldCheck,
  'Likely False': ShieldAlert,
  Misleading: TriangleAlert,
  Unverified: ShieldQuestion,
};

/** Shield-family icon per verdict; colour is supplied by the caller/theme. */
export const VerdictIcon = ({
  verdict,
  color,
  size = tokens.size.iconLarge,
}: {
  verdict: Verdict;
  color: string;
  size?: number;
}) => {
  const Icon = VERDICT_ICONS[verdict] ?? CircleHelp;
  return <Icon color={color} size={size} strokeWidth={tokens.stroke.active} />;
};

export const relationIconName = (r: EvidenceRelation): LucideIcon =>
  r === 'SUPPORTS' ? ShieldCheck : r === 'CONTRADICTS' ? ShieldAlert : CircleHelp;
