import type { ReactNode } from 'react';

import { CATEGORY_INFO, isAllYear } from '@/wardrobe/categories';
import { makeMain, toggled, type Edits } from '@/wardrobe/form/details';
import { colorName, LEVELS, PATTERN_LABELS, SEASON_LABELS, WARMTH_LABELS } from '@/wardrobe/form/labels';
import { CATEGORIES, OCCASIONS, PATTERNS, SEASONS, type Category, type GarmentDetails, type Occasion } from '@/wardrobe/types';

import { supabase } from '../supabase';
import { useLoad } from '../useLoad';

const OCCASION_LABELS: Record<Occasion, string> = {
  everyday: 'Everyday', work: 'Work', sport: 'Sport', 'going-out': 'Going out', formal: 'Formal',
};

/** Off unless switched on in Settings. Then nothing about occasions shows, as on the phone. */
async function fetchOccasionsEnabled(): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('occasions_enabled').is('deleted_at', null).maybeSingle();
  return (data as { occasions_enabled?: unknown } | null)?.occasions_enabled === true;
}

type Props = {
  value: GarmentDetails;
  onChange: (change: Edits) => void;
  /** Present when the colours were changed and can be put back. */
  onResetColors?: () => void;
  disabled?: boolean;
};

/** The phone's form (src/wardrobe/form/GarmentForm.tsx), for adding and editing. Nothing in it is required. */
export function PieceForm({ value, onChange, onResetColors, disabled = false }: Props) {
  const { data: occasionsOn = false } = useLoad(fetchOccasionsEnabled);
  return (
    <fieldset className="piece-form" disabled={disabled}>
      <label>Name (optional)
        <input value={value.name} placeholder={CATEGORY_INFO[value.category].label} maxLength={80} onChange={(event) => onChange({ name: event.target.value })} />
      </label>
      <label>Category
        <select value={value.category} onChange={(event) => onChange({ category: event.target.value as Category })}>
          {CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_INFO[category].label}</option>)}
        </select>
      </label>
      <Field title="Colours">
        {value.colors.length === 0 && <p className="muted small">No colours</p>}
        {value.colors.map((color, index) => {
          const name = colorName(color.hex);
          return (
            <div key={`${color.hex}-${index}`} className="color-row">
              <span className="swatch" style={{ background: color.hex }} />
              <span className="grow">{name}</span>
              {index === 0
                ? <span className="muted small">Main</span>
                : <button type="button" className="link small" aria-label={`Make ${name} the main colour`} onClick={() => onChange({ colors: makeMain(value.colors, index) })}>Make main</button>}
              <button type="button" className="link small" aria-label={`Remove ${name}`} onClick={() => onChange({ colors: value.colors.filter((_, other) => other !== index) })}>Remove</button>
            </div>
          );
        })}
        {onResetColors && <button type="button" className="link small color-reset" onClick={onResetColors}>Undo colour changes</button>}
      </Field>
      {!isAllYear(value.category) && (
        <Field title="Seasons">
          <Choices options={SEASONS} labels={SEASON_LABELS} selected={value.seasons} onPick={(season) => onChange({ seasons: toggled(SEASONS, value.seasons, season) })} />
        </Field>
      )}
      <Field title="Warmth">
        <Choices options={LEVELS} labels={WARMTH_LABELS} selected={[value.warmth]} onPick={(warmth) => onChange({ warmth })} />
      </Field>
      <Field title="Pattern">
        <Choices options={PATTERNS} labels={PATTERN_LABELS} selected={[value.pattern]} onPick={(pattern) => onChange({ pattern })} />
      </Field>
      {occasionsOn && (
        <Field title="Occasions">
          <Choices options={OCCASIONS} labels={OCCASION_LABELS} selected={value.occasions} onPick={(occasion) => onChange({ occasions: toggled(OCCASIONS, value.occasions, occasion) })} />
        </Field>
      )}
      <label className="check">
        <input type="checkbox" checked={value.rainOk} onChange={(event) => onChange({ rainOk: event.target.checked })} />
        Fine in rain
      </label>
      <label>Note (optional)
        <textarea value={value.note} rows={3} maxLength={500} placeholder="Anything worth remembering" onChange={(event) => onChange({ note: event.target.value })} />
      </label>
    </fieldset>
  );
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="stack-s" role="group" aria-label={title}>
      <span className="label">{title}</span>
      {children}
    </div>
  );
}

function Choices<T extends string | number>({ options, labels, selected, onPick }: {
  options: readonly T[]; labels: Record<T, string>; selected: readonly T[]; onPick: (option: T) => void;
}) {
  return (
    <div className="add-categories">
      {options.map((option) => (
        <button key={option} type="button" className={selected.includes(option) ? 'seg active' : 'seg'} aria-pressed={selected.includes(option)} onClick={() => onPick(option)}>
          {labels[option]}
        </button>
      ))}
    </div>
  );
}
