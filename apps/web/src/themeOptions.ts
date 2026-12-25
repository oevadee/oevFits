import { paletteFor } from '@oevfits/core/theme/colors';
import type { ThemeStoreOptions } from 'oev-design-system/web';


/** For the theme store, and for the script of the first paint, which the server writes. */
export const THEME_OPTIONS = {
  storageKey: 'oevfits-web.theme',
  // The only colour that is not in the design system: what lies behind a garment.
  variables: (accentTheme, scheme) => ({ '--tile': paletteFor(accentTheme, scheme).garmentTile }),
} satisfies Pick<ThemeStoreOptions, 'storageKey' | 'variables'>;
