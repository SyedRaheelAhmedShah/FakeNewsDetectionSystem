// Design tokens — single source of truth for the mobile UI.
// Values are density-independent. Existing keys keep their original values so
// every screen that already consumes them keeps its proportions; new keys are
// additive (type scale, elevation; verdict semantics live in theme/index.ts).
export const tokens = {
  spacing: {
    xxs: 2,
    xs: 4,
    compact: 6,
    sm: 8,
    regular: 12,
    roomy: 14,
    md: 16,
    lg: 24,
    section: 32,
    xl: 40,
    xxl: 48,
  },
  radius: { xs: 6, sm: 8, md: 14, lg: 24, xl: 32, pill: 999 },
  // Font sizes. Pair with `lineHeight` below (or `typeScale`) — never render
  // body copy without an explicit line height.
  type: {
    caption: 11,
    small: 12,
    body: 14,
    subtitle: 16,
    title: 22,
    display: 32,
  },
  lineHeight: {
    caption: 15,
    small: 17,
    body: 21,
    subtitle: 23,
    title: 28,
    display: 38,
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
    iconSmall: 16,
    avatar: 44,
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
  tracking: { tight: -0.8, snug: -0.4, wide: 1, wider: 1.4 },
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
    pulse: 900,
    stagger: 60,
    springFriction: 5,
    initialScale: 0.6,
    pressScale: 0.98,
    entranceOffset: 8,
  },
  opacity: { disabled: 0.5, pressed: 0.85, faint: 0.6, hidden: 0 },
  // Upper bound for user font scaling so fixed-height chrome (tab bar, inputs) never breaks.
  maxFontScale: 1.3,
} as const;

/**
 * Named typographic roles: size + lineHeight + weight + tracking together, so
 * screens pick a role instead of re-deriving a pairing each time.
 */
export const typeScale = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8 },
  h1: { fontSize: 27, lineHeight: 33, fontWeight: '800', letterSpacing: -0.6 },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4 },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '400', letterSpacing: 0 },
  bodyStrong: { fontSize: 14, lineHeight: 21, fontWeight: '700', letterSpacing: 0 },
  bodySmall: { fontSize: 13, lineHeight: 19, fontWeight: '400', letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '400', letterSpacing: 0 },
  eyebrow: { fontSize: 11, lineHeight: 15, fontWeight: '700', letterSpacing: 1.2 },
  button: { fontSize: 15, lineHeight: 20, fontWeight: '800', letterSpacing: 0 },
  buttonSmall: { fontSize: 13, lineHeight: 18, fontWeight: '700', letterSpacing: 0 },
} as const;

/**
 * Elevation presets (iOS shadow + Android elevation). Spread into a style
 * object; override shadowColor with a palette colour when tinting matters.
 */
export const elevation = {
  none: { shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0 },
  sm: { shadowColor: '#020617', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  md: { shadowColor: '#020617', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  lg: { shadowColor: '#020617', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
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
  // Verdict semantics (mode-independent anchors; palettes refine per theme).
  likelyReal: '#047857',
  likelyFalse: '#b91c1c',
  unverified: '#b45309',
} as const;
