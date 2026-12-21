import { accentThemeIds, accentThemes } from '@/theme/colors';
import type { ThemePreference } from '@/theme/types';

import { setTheme, useTheme } from '../theme';
import { Icon } from '../ui/icons';

const MODES: { value: ThemePreference; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match device' },
];

/** Dark, light or the device's own, and the colour of the whole site. */
export function ThemeCard() {
  const { preference, accent, scheme } = useTheme();
  return (
    <section className="card stack-s">
      <h2 className="title-s">Theme</h2>
      <div className="segmented" role="group" aria-label="Theme">
        {MODES.map(({ value, label }) => (
          <button key={value} className={value === preference ? 'chip active' : 'chip'} aria-pressed={value === preference}
            onClick={() => setTheme({ preference: value })}>{label}</button>
        ))}
      </div>
      <div className="theme-swatches" role="group" aria-label="Colour">
        {accentThemeIds.map((id) => {
          const shades = accentThemes[id][scheme];
          return (
            <button key={id} className={id === accent ? 'theme-swatch on' : 'theme-swatch'} aria-label={accentThemes[id].name} aria-pressed={id === accent}
              title={accentThemes[id].name} onClick={() => setTheme({ accent: id })}>
              <span style={{ background: shades.accent, color: shades.onAccent }}>{id === accent && <Icon name="check" size={18} />}</span>
            </button>
          );
        })}
      </div>
      <p className="small muted">{accentThemes[accent].name}. Applies to this browser; your iPhone keeps its own theme.</p>
    </section>
  );
}
