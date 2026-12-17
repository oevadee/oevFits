/**
 * SQL for the update time of a change, with the phone's clock as its parameter. Of two versions of a
 * row the newest wins everywhere, so a change must be newer than what it changes, also after the
 * clock was set back and for a row that came from a phone whose clock is ahead.
 */
export const NEXT_VERSION = 'MAX(?, MAX(updated_at, COALESCE(deleted_at, 0)) + 1)';
