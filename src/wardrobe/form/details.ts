import { defaultDetails } from '../categories';
import type { Category, GarmentColor, GarmentDetails } from '../types';

/**
 * Only the fields the user changed. Everything else is worked out when needed, so a new
 * category or a new photo can never overwrite something the user chose.
 */
export type Edits = Partial<GarmentDetails>;

/** What the form shows: category defaults, then detected colours, then the user's own changes. */
export function draftDetails(category: Category, detected: GarmentColor[], edits: Edits): GarmentDetails {
  return { ...defaultDetails(category), colors: detected, ...edits, category };
}

/** What gets stored. Trimmed only here, or the form would swallow spaces while typing. */
export function newDetails(category: Category, detected: GarmentColor[], edits: Edits): GarmentDetails {
  return tidy(draftDetails(category, detected, edits));
}

/** The edits that really differ from what is stored. */
export function changedFields(saved: GarmentDetails, edits: Edits): Edits {
  const next = tidy({ ...saved, ...edits });
  const changed = (Object.keys(edits) as (keyof GarmentDetails)[]).filter(
    (field) => !sameValue(field, saved[field], next[field]),
  );
  return Object.fromEntries(changed.map((field) => [field, next[field]]));
}

/** Text that was typed and removed again is not worth a question. */
export function hasEdits(edits: Edits): boolean {
  return Object.values(edits).some((value) => typeof value !== 'string' || value.trim() !== '');
}

export function withoutEdit(edits: Edits, field: keyof GarmentDetails): Edits {
  const { [field]: _, ...rest } = edits;
  return rest;
}

/** The first colour is the main one. */
export function makeMain(colors: GarmentColor[], index: number): GarmentColor[] {
  const main = colors[index];
  return main ? [main, ...colors.filter((_, other) => other !== index)] : colors;
}

/** Adds or removes `value`, keeping the order of `all`. */
export function toggled<T>(all: readonly T[], chosen: readonly T[], value: T): T[] {
  return all.filter((item) => chosen.includes(item) !== (item === value));
}

function tidy(details: GarmentDetails): GarmentDetails {
  return { ...details, name: details.name.trim(), note: details.note.trim() };
}

function sameValue(field: keyof GarmentDetails, a: unknown, b: unknown): boolean {
  if (field === 'seasons') return sameList([...(a as string[])].sort(), [...(b as string[])].sort());
  if (field === 'colors') {
    const key = ({ hex, share }: GarmentColor) => `${hex.toUpperCase()} ${share}`;
    return sameList((a as GarmentColor[]).map(key), (b as GarmentColor[]).map(key));
  }
  return a === b;
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}
