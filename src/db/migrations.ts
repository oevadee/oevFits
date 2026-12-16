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

  // Categories and patterns have no CHECK: the lists will grow, and SQLite cannot change a CHECK
  // without rebuilding the table. Deleted rows stay, marked by deleted_at, for a later sync.
  `CREATE TABLE garments (
     id TEXT PRIMARY KEY NOT NULL CHECK (id <> ''),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER,
     name TEXT NOT NULL,
     category TEXT NOT NULL CHECK (category <> ''),
     seasons TEXT NOT NULL CHECK (json_valid(seasons)),
     warmth INTEGER NOT NULL CHECK (warmth BETWEEN 1 AND 5),
     formality INTEGER NOT NULL CHECK (formality BETWEEN 1 AND 5),
     pattern TEXT NOT NULL CHECK (pattern <> ''),
     colors TEXT NOT NULL CHECK (json_valid(colors)),
     rain_ok INTEGER NOT NULL CHECK (rain_ok IN (0, 1)),
     status TEXT NOT NULL CHECK (status IN ('available', 'laundry', 'archived')),
     note TEXT NOT NULL
   );
   CREATE INDEX garments_category ON garments (category, created_at) WHERE deleted_at IS NULL;
   CREATE INDEX garments_status ON garments (status, created_at) WHERE deleted_at IS NULL;
   CREATE TABLE garment_photos (
     id TEXT PRIMARY KEY NOT NULL CHECK (id <> ''),
     garment_id TEXT NOT NULL REFERENCES garments (id),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER,
     cutout_path TEXT NOT NULL CHECK (cutout_path <> ''),
     thumbnail_path TEXT NOT NULL CHECK (thumbnail_path <> ''),
     original_path TEXT NOT NULL CHECK (original_path <> ''),
     width INTEGER NOT NULL CHECK (width > 0),
     height INTEGER NOT NULL CHECK (height > 0)
   );
   CREATE UNIQUE INDEX garment_photos_current ON garment_photos (garment_id)
     WHERE deleted_at IS NULL;`,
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
