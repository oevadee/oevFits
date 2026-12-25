import { accentThemeIds, DEFAULT_ACCENT_THEME } from '@oevfits/core/theme/colors';
import { appIconFor } from 'oev-design-system/app-icon';

import appJson from '../../app.json';


test('every theme but the default has an alternate icon in app.json, with all three variants', () => {
  const plugin = appJson.expo.plugins.find(
    (entry) => Array.isArray(entry) && entry[0] === 'expo-alternate-app-icons',
  ) as [string, { name: string; ios: Record<string, string> }[]];
  const configured = plugin[1];

  expect(appIconFor(DEFAULT_ACCENT_THEME)).toBeNull();
  const wanted = accentThemeIds.filter((id) => id !== DEFAULT_ACCENT_THEME).map(appIconFor);
  expect(configured.map((icon) => icon.name)).toEqual(wanted);
  for (const icon of configured) expect(Object.keys(icon.ios).sort()).toEqual(['dark', 'light', 'tinted']);
});
