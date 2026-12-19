import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { tokens } from '../theme/tokens';
import { clamp } from './helpers';

export type Breakpoint = 'compact' | 'regular' | 'tablet' | 'wide';
const ORDER: readonly Breakpoint[] = ['compact', 'regular', 'tablet', 'wide'];

const { layout, scale: range } = tokens;

export const getBreakpoint = (width: number): Breakpoint =>
  width >= layout.wide ? 'wide' : width >= layout.tablet ? 'tablet' : width >= layout.compact ? 'regular' : 'compact';

/**
 * Single source of truth for adaptive layout.
 * Everything is derived from the live window size, so rotation, split-screen,
 * foldables and tablets all work without per-device branches.
 */
export function useResponsive() {
  const { width, height, fontScale } = useWindowDimensions();

  return useMemo(() => {
    const widthRatio = width / layout.baseWidth;
    const heightRatio = height / layout.baseHeight;

    const scale = (size: number) => size * clamp(widthRatio, range.widthMin, range.widthMax);
    const verticalScale = (size: number) => size * clamp(heightRatio, range.heightMin, range.heightMax);
    const moderateScale = (size: number, factor: number = range.defaultFactor) => size + (scale(size) - size) * factor;
    const fontSize = (size: number) => moderateScale(size, range.fontFactor);
    const spacing = (size: number) => moderateScale(size, range.spacingFactor);

    const breakpoint = getBreakpoint(width);
    const isTablet = width >= layout.tablet;
    const isLandscape = width > height;

    /** Pick a value for the current breakpoint, falling back to the nearest smaller one. */
    const select = <T,>(values: Partial<Record<Breakpoint, T>> & { compact: T }): T => {
      for (let i = ORDER.indexOf(breakpoint); i >= 0; i -= 1) {
        const value = values[ORDER[i]];
        if (value !== undefined) return value;
      }
      return values.compact;
    };

    return {
      width,
      height,
      fontScale,
      breakpoint,
      scale,
      verticalScale,
      moderateScale,
      fontSize,
      spacing,
      select,
      isSmallDevice: width < layout.compact,
      isTablet,
      isLandscape,
      /** Wide enough (tablet / landscape phone) to show a side-by-side layout. */
      isTwoPane: isTablet && isLandscape,
      gutter: tokens.gutter[breakpoint],
      contentMaxWidth: isTablet ? layout.maxContent : width,
      formMaxWidth: Math.min(width, layout.maxForm),
    };
  }, [width, height, fontScale]);
}
