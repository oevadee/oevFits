import type { SqlDb } from './sql';

/** Index + 1 is the schema version. Append only: never edit an entry that has shipped. */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS lab_items (
     id TEXT PRIMARY KEY NOT NULL,
     created_at INTEGER NOT NULL,
     scenario TEXT NOT NULL,
     verdict TEXT NOT NULL,
     note TEXT NOT NULL,
     format TEXT NOT NULL,
     cutout_path TEXT NOT NULL,
     thumbnail_path TEXT NOT NULL,
     original_path TEXT NOT NULL,
     width INTEGER NOT NULL,
     height INTEGER NOT NULL,
     png_bytes INTEGER NOT NULL,
     webp_bytes INTEGER,
     webp_kept_alpha INTEGER,
     instance_count INTEGER NOT NULL,
     analyze_ms REAL NOT NULL,
     render_ms REAL NOT NULL
   );
   CREATE INDEX IF NOT EXISTS lab_items_created_at ON lab_items (created_at);
   CREATE TABLE IF NOT EXISTS meta (
     key TEXT PRIMARY KEY NOT NULL,
     value TEXT NOT NULL
   );`,
];

/** Brings the schema up to date. Each step commits together with its version number. */
export async function migrate(
  db: SqlDb,
  migrations: readonly string[] = MIGRATIONS,
): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const current = row?.user_version ?? 0;
  if (current > migrations.length) {
    throw new Error(
      `Database is version ${current}, but this build only knows version ${migrations.length}. Install a newer build.`,
    );
  }
  for (const [index, sql] of migrations.entries()) {
    if (index < current) continue;
    try {
      // One exec call, so no other query can slip into the transaction.
      await db.execAsync(`BEGIN IMMEDIATE; ${sql}; PRAGMA user_version = ${index + 1}; COMMIT;`);
    } catch (error) {
      // Fails when the transaction never began; the first error is the useful one.
      await db.execAsync('ROLLBACK').catch(() => {});
      throw error;
    }
  }
}
