/** The weather of one calendar day, for the hours people are out (8 to 20). Celsius and mm. */
export type DayWeather = {
  /** YYYY-MM-DD on the phone's calendar. */
  date: string;
  /** Mean "feels like" temperature. Drives how warm an outfit should be. */
  feelsDay: number;
  feelsHigh: number;
  feelsLow: number;
  /** Highest hourly chance, 0..100. */
  rainChance: number;
  rainMm: number;
  /** True when shoes and jackets should cope with water, so also for snow. */
  wet: boolean;
  /** WMO code of the most significant weather of the day. Null when set by hand. */
  code: number | null;
  source: 'forecast' | 'manual';
  /** When the forecast was fetched, in ms. An old one is still used offline. */
  fetchedAt: number;
};

export type Place = {
  /** Shown to the user, e.g. 'Warsaw'. */
  name: string;
  /** Rounded to 0.1 degrees, about 10 km, so the exact position never leaves the phone. */
  latitude: number;
  longitude: number;
};

/** The answer to "How does it feel outside?" when there is no forecast. */
export type ManualWeather = 'freezing' | 'cold' | 'mild' | 'warm' | 'hot';
