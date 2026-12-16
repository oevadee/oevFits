import type { SqlDb } from '@/db/sql';

import type { SurvivalReport } from '../types';

export type LaunchStats = Pick<SurvivalReport, 'firstLaunchAt' | 'launchCount' | 'containerMoves'>;

async function readMeta(db: SqlDb): Promise<Map<string, string>> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM meta',
    [],
  );
  return new Map(rows.map((row) => [row.key, row.value]));
}

function toStats(meta: Map<string, string>): LaunchStats {
  return {
    firstLaunchAt: Number(meta.get('firstLaunchAt') ?? 0),
    launchCount: Number(meta.get('launchCount') ?? 0),
    containerMoves: Number(meta.get('containerMoves') ?? 0),
  };
}

/** All zero until the first launch is recorded. */
export async function readLaunches(db: SqlDb): Promise<LaunchStats> {
  return toStats(await readMeta(db));
}

export async function writeLaunch(db: SqlDb, documentUri: string, now: number): Promise<void> {
  const meta = await readMeta(db);
  const stats = toStats(meta);
  const lastUri = meta.get('documentUri');
  const moved = lastUri !== undefined && lastUri !== documentUri;
  // One statement, so the values can never be half written.
  await db.runAsync(
    `INSERT INTO meta (key, value) VALUES
       ('firstLaunchAt', ?), ('launchCount', ?), ('containerMoves', ?), ('documentUri', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [
      String(stats.firstLaunchAt || now),
      String(stats.launchCount + 1),
      String(stats.containerMoves + (moved ? 1 : 0)),
      documentUri,
    ],
  );
}
