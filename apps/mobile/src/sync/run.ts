import type { Db } from '@oevfits/core/db/sql';

import type { Cloud, User } from './cloud';
import { downloadPhotos, reviveGarments } from './photos';
import { pull } from './pull';
import { syncProfile } from './profile';
import { push } from './push';
import { setState } from './state';
import type { SyncKind } from './types';

/** What the steps of one run share. */
export type Run = {
  db: Db;
  cloud: Cloud;
  user: User;
  /** Throws when the run should end here. Called before every request. */
  checkpoint(): void;
  /** Updates the status. */
  report(): Promise<void>;
  /** What changed on the phone since the last `notify`. */
  changed: Set<SyncKind>;
  /** Tells the app about `changed`. */
  notify(): void;
  /** No room left for photos, here or in the cloud. */
  isFull: boolean;
};

/** Sends, then reads, then gets photos. Throws a CloudError when it has to stop; what is done stays done. */
export async function runSync(run: Run): Promise<void> {
  await push(run);
  await pull(run);
  await syncProfile(run);
  await reviveGarments(run);
  run.notify();
  // Photos come in rounds, and reading can lead to changes of its own.
  let hasMore: boolean;
  do {
    hasMore = await push(run);
  } while (hasMore);
  await setState(run.db, 'last_synced_at', String(Date.now()));
  await run.report();
  try {
    await downloadPhotos(run);
  } finally {
    run.notify();
  }
}
