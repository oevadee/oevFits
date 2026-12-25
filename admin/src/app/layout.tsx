import type { Metadata, Viewport } from 'next';
import { DEFAULT_ACCENT_THEME, paletteFor, themeScript } from 'oev-design-system/web';
import type { ReactNode } from 'react';

import 'oev-design-system/web.css';
import './app.css';

import { Site } from '../Site';
import { Theme } from '../Theme';
import { THEME_OPTIONS } from '../themeOptions';

export const metadata: Metadata = {
  title: { default: 'oevFits', template: '%s · oevFits' },
  description: 'Your wardrobe, your outfits and your friends.',
  robots: { index: false },
};

/** What the server paints. `themeScript` then sets that of the saved theme. */
export const viewport: Viewport = { viewportFit: 'cover', themeColor: paletteFor(DEFAULT_ACCENT_THEME, 'dark').background };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript(THEME_OPTIONS) }} />
        <Theme><Site>{children}</Site></Theme>
      </body>
    </html>
  );
}
