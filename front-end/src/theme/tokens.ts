// Change these values to customize the entire mobile UI. Values are density-independent.
export const tokens = {
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xxs: 2,
    compact: 6,
    regular: 12,
    roomy: 14,
    section: 32,
  },
  radius: { sm: 8, md: 14, lg: 24, pill: 999 },
  type: {
    caption: 11,
    small: 12,
    body: 14,
    subtitle: 16,
    title: 22,
    display: 32,
  },
  touch: 48,
  layout: {
    compact: 360,
    tablet: 768,
    wide: 1024,
    maxContent: 650,
    maxForm: 480,
    baseWidth: 390,
    baseHeight: 844,
  },
  // Horizontal screen padding per breakpoint (see utils/responsive.ts).
  gutter: { compact: 16, regular: 24, tablet: 32, wide: 40 },
  size: {
    brand: 64,
    brandLarge: 96,
    icon: 20,
    iconLarge: 24,
    otpCell: 56,
    hero: {
      min: 96,
      max: 176,
      ratio: 0.3,
      radiusDivisor: 3.2,
      glyphRatio: 0.47,
    },
    glyphRatio: 0.5,
    otpDigitRatio: 0.45,
  },
  stroke: { regular: 2, active: 2.4 },
  tracking: { tight: -0.8 },
  // Clamp ranges and damping used by utils/responsive.ts so screens scale smoothly but never extremely.
  scale: {
    widthMin: 0.85,
    widthMax: 1.25,
    heightMin: 0.85,
    heightMax: 1.2,
    defaultFactor: 0.5,
    fontFactor: 0.35,
    spacingFactor: 0.7,
  },
  border: { thin: 1, focus: 2 },
  motion: {
    fast: 150,
    base: 250,
    slow: 600,
    springFriction: 5,
    initialScale: 0.6,
  },
  opacity: { disabled: 0.5, pressed: 0.85, hidden: 0 },
  // Upper bound for user font scaling so fixed-height chrome (tab bar, inputs) never breaks.
  maxFontScale: 1.3,
} as const;
// Legacy visual sizes are mapped centrally to preserve the existing UI proportions.
export const space = (value: number) => (value * tokens.spacing.md) / 16;
export const radius = (value: number) =>
  value === 999 ? tokens.radius.pill : (value * tokens.radius.md) / 14;
export const font = (value: number) => (value * tokens.type.body) / 14;
export const dimension = (value: number) => (value * tokens.touch) / 48;
export const brandColors = {
  primary: '#4f46e5',
  secondary: '#6366f1',
  gradientEnd: '#6a6ff2',
  shadow: '#020617',
  accent: '#818cf8',
  pale: '#a5b4fc',
  headerMuted: '#94a3b8',
  success: '#1ee145',
  danger: '#e11e1e',
  headerLight: '#0f172a',
  headerDark: '#111a2e',
  text: '#111a2e',
  onPrimary: '#ffffff',
  onPrimaryMuted: 'rgba(255,255,255,0.8)',
  glass: 'rgba(255,255,255,0.18)',
  glassBorder: 'rgba(255,255,255,0.35)',
} as const;
