import { countMissing } from '@/db/files';

import { useSyncStatus } from '..';

/** Stored files never move or change, so one look at each is enough. */
const present = new Set<string>();

function isPresent(path: string): boolean {
  if (present.has(path)) return true;
  if (countMissing([path]) > 0) return false;
  present.add(path);
  return true;
}

/**
 * Whether a stored photo can be shown. A garment from another phone arrives before its photos do.
 * Looks again whenever the sync status changes, so the photo appears when its file does.
 * Without cloud settings every photo was taken here, and nothing is checked.
 */
export function usePhotoState(path: string): 'here' | 'arriving' | 'missing' {
  const { configured, downloading } = useSyncStatus();
  if (!configured || isPresent(path)) return 'here';
  return downloading > 0 ? 'arriving' : 'missing';
}
