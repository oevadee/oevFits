import type { Rating, RatingInput } from '@oevfits/core/ratings/types';

/** What has been filled in so far. Nothing is chosen for the owner. */
export type Draft = Partial<Omit<RatingInput, 'note'>> & { note: string };

export const draftOf = (rating: Rating | null): Draft =>
  rating
    ? { look: rating.look, feel: rating.feel, comfort: rating.comfort, warmth: rating.warmth, note: rating.note }
    : { note: '' };

/** The rating, once nothing that it needs is missing. */
export function complete({ look, feel, comfort, warmth, note }: Draft): RatingInput | null {
  return look && feel && comfort && warmth ? { look, feel, comfort, warmth, note: note.trim() } : null;
}

const FIELDS = ['look', 'feel', 'comfort', 'warmth'] as const;

export const isChanged = (draft: Draft, saved: Draft): boolean =>
  FIELDS.some((field) => draft[field] !== saved[field]) || draft.note.trim() !== saved.note.trim();
