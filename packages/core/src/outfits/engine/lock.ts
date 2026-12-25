import { CATEGORY_INFO } from '../../wardrobe/categories';
import type { Garment } from '../../wardrobe/types';
import type { DayWeather } from '../../weather/types';

import { headwearAllowed, inSeason, shortsAllowed } from './rules';

/** Why a locked garment would not have been picked today. Outfits still wear it. */
export type LockClash = 'light' | 'warm' | 'rain';

export function lockClash(garment: Garment, weather: DayWeather): LockClash | null {
  const { slot } = CATEGORY_INFO[garment.category];
  if (slot === 'shoes' && weather.wet && !garment.rainOk) return 'rain';
  if (garment.category === 'shorts' && !shortsAllowed(weather)) return 'light';
  if (slot === 'head' && !headwearAllowed(garment, weather)) {
    if (garment.category === 'beanie') return 'warm';
    return weather.wet ? 'rain' : 'light';
  }
  // A T-shirt out of season goes under a layer, as it always does.
  if (slot === 'base' || inSeason(garment, weather)) return null;
  return weather.feelsDay >= 14 ? 'warm' : 'light';
}
