import type { DayWeather } from './types';

/** '3°', with a real minus sign so that VoiceOver says "minus". */
export function degrees(value: number): string {
  const rounded = Math.round(value);
  return `${rounded < 0 ? '\u2212' : ''}${Math.abs(rounded)}°`;
}

const isSnow = (code: number | null) => code !== null && ((code >= 71 && code <= 77) || code === 85 || code === 86);

export function describeRain({ source, wet, code, rainChance }: DayWeather): string {
  if (source === 'manual') return wet ? 'Wet' : 'Dry';
  if (isSnow(code)) return 'Snow';
  if (rainChance < 20 && !wet) return 'Dry';
  return rainChance > 0 ? `${Math.round(rainChance)}% rain` : 'Rain';
}

export const describeFeels = ({ feelsDay }: DayWeather): string => `Feels like ${degrees(feelsDay)}`;
