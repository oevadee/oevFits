import { Button, Chip, Switch, TextField } from 'oev-design-system/web';
import type { ReactNode } from 'react';

import { CATEGORY_INFO, isAllYear } from '@/wardrobe/categories';
import { makeMain, toggled, type Edits } from '@/wardrobe/form/details';
import { colorName, LEVELS, PATTERN_LABELS, SEASON_LABELS, WARMTH_LABELS } from '@/wardrobe/form/labels';
import { CATEGORIES, OCCASIONS, PATTERNS, SEASONS, type Category, type GarmentDetails, type Occasion } from '@/wardrobe/types';

import { useEnabledCategories, useProfile } from '../profile';

const OCCASION_LABELS: Record<Occasion, string> = {
  everyday: 'Everyday', work: 'Work', sport: 'Sport', 'going-out': 'Going out', formal: 'Formal',
};

type Props = {
  value: GarmentDetails;
  onChange: (change: Edits) => void;
  /** Present when the colours were changed and can be put back. */
  onResetColors?: () => void;
  disabled?: boolean;
};

/** The phone's form (src/wardrobe/form/GarmentForm.tsx), for adding and editing. Nothing in it is required. */
export function PieceForm({ value, onChange, onResetColors, disabled = false }: Props) {
  // Off unless switched on in Settings. Then nothing about occasions shows, as on the phone.
  const { profile } = useProfile();
  const occasionsOn = profile?.occasions_enabled === true;
  const enabled = useEnabledCategories();
  // The piece's own category stays on offer, also when it is switched off.
  const categories = CATEGORIES.filter((category) => category === value.category || enabled.includes(category));
  return (
    <fieldset className="piece-form" disabled={disabled}>
      <TextField label="Name (optional)" value={value.name} placeholder={CATEGORY_INFO[value.category].label} maxLength={80}
        autoCapitalize="sentences" autoCorrect="on" spellCheck onChangeText={(name) => onChange({ name })} />
      <label className="oev-field">
        <span className="oev-field-label">Category</span>
        <select className="oev-input" value={value.category} onChange={(event) => onChange({ category: event.target.value as Category })}>
          {categories.map((category) => <option key={category} value={category}>{CATEGORY_INFO[category].label}</option>)}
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
                : <Button variant="quiet" small label="Make main" aria-label={`Make ${name} the main colour`} onPress={() => onChange({ colors: makeMain(value.colors, index) })} />}
              <Button variant="quiet" small label="Remove" aria-label={`Remove ${name}`} onPress={() => onChange({ colors: value.colors.filter((_, other) => other !== index) })} />
            </div>
          );
        })}
        {onResetColors && <Button className="start" variant="quiet" small label="Undo colour changes" onPress={onResetColors} />}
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
      <Switch label="Fine in rain" value={value.rainOk} disabled={disabled} onChange={(rainOk) => onChange({ rainOk })} />
      <label className="oev-field">
        <span className="oev-field-label">Note (optional)</span>
        <textarea className="oev-input area" value={value.note} rows={3} maxLength={500} placeholder="Anything worth remembering" onChange={(event) => onChange({ note: event.target.value })} />
      </label>
    </fieldset>
  );
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="stack-s" role="group" aria-label={title}>
      <span className="oev-field-label">{title}</span>
      {children}
    </div>
  );
}

function Choices<T extends string | number>({ options, labels, selected, onPick }: {
  options: readonly T[]; labels: Record<T, string>; selected: readonly T[]; onPick: (option: T) => void;
}) {
  return (
    <div className="chips">
      {options.map((option) => (
        <Chip key={option} label={labels[option]} selected={selected.includes(option)} onPress={() => onPick(option)} />
      ))}
    </div>
  );
}
