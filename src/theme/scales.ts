import type { TextStyle } from 'react-native';

/** Multiples of 4. */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

/** `xl` is for the big outfit and garment cards. */
export const radius = { sm: 8, md: 12, lg: 20, xl: 28, full: 999 } as const;

/** Apple's minimum touch target. */
export const minTouch = 44;

/** No fontFamily, so iOS uses the system font. */
export const type = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof type;
