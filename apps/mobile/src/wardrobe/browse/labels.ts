import { displayName } from '../categories';
import type { Garment, Status } from '../types';

export const STATUS_LABELS: Record<Status, string> = {
  available: 'Available',
  laundry: 'In laundry',
  archived: 'Archived',
};

/** What VoiceOver adds, and what the detail view shows, while a photo is not on this phone. */
export const PHOTO_LABELS = { arriving: 'Photo on its way', missing: 'Photo missing' } as const;

/** For VoiceOver. Says the state only when it is not the normal one. */
export function spokenName(garment: Garment): string {
  const name = displayName(garment);
  return garment.status === 'available' ? name : `${name}, ${STATUS_LABELS[garment.status].toLowerCase()}`;
}
