/**
 * Shopsmart design tokens: the single source of colours, spacing, radius and fonts.
 * Values come from the design boards (see docs/01-screen-analysis.md §8).
 * Never hard-code a colour in a screen: import it from here.
 */

export const colors = {
  primary: '#264653', // dark slate teal: main buttons, logo "Shop", active states
  primaryDisabled: '#BEC8CB',
  onPrimary: '#FFFFFF',

  google: '#5B4EED', // "Signup / Login with Google"
  secondaryBg: '#EAF5F4', // "Signup / Login with Phone"
  link: '#5B4EED', // "See more"

  success: '#228176',
  successText: '#154F48',
  danger: '#E5484D',
  dangerButton: '#CE2C31', // darker than `danger`, so white text on it is easy to read
  warningBg: '#FFF5E1',
  promoBg: '#FFF6E6', // Home banner (matches the edge of its picture), Notifications note
  delete: '#FF1B1B', // bin icon
  toggleOn: '#5B4EED',
  toggleTrackOn: '#ADA6F6',
  progress: '#776CF0', // ring on the current step of an order
  progressPale: '#BCB6F8', // ring on the steps still to come
  coral: '#FFA2A2', // sliders, "More" circle on Search
  track: '#ECEEEF', // sliders, "Smart search" tile
  badge: '#FF1B1B', // number of active filters
  tipBg: '#FFDA96', // "How to prepare your item"

  textPrimary: '#172B33',
  textSecondary: '#4B6570',
  textMuted: '#6E7B7F', // placeholders, terms text, "Or"

  background: '#FFFFFF',
  surface: '#F4F6F7',
  selectedBg: '#E9EDEE', // open group on Categories
  neutralBg: '#E1E4E5', // "More" circle on Home
  border: '#E1E3E4', // dividers, light outlines
  inputBorder: '#8E999C',
  iconMuted: '#81949B', // heart on product cards, before it is tapped
  codeBorder: '#C5CACC',
  checkboxBorder: '#A6B3B8',
  dotInactive: '#A6B3B8',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screen: 20, // screen side padding
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  pill: 999,
} as const;

/** Font family names registered in src/app/_layout.tsx (Inter). */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const typography = {
  /** Large centred headline, e.g. onboarding */
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.5, color: colors.textPrimary },
  h1: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, color: colors.textPrimary },
  h2: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, color: colors.textPrimary },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textPrimary },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20 },
} as const;
