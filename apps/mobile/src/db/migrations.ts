import type { SqlDb } from '@oevfits/core/db/sql';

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

  // The owner dropped formality and named his own patterns.
  `ALTER TABLE garments DROP COLUMN formality;
   UPDATE garments SET pattern = CASE pattern WHEN 'solid' THEN 'solid' WHEN 'print' THEN 'graphic' ELSE 'pattern' END;`,

  // One row per outfit that was offered on a day. Outfits nobody picked stay as 'shown', which is
  // not a dislike. date is the phone's own calendar day, YYYY-MM-DD.
  `CREATE TABLE outfits (
     id TEXT PRIMARY KEY NOT NULL CHECK (id <> ''),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER,
     date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
     position INTEGER NOT NULL,
     outcome TEXT NOT NULL CHECK (outcome IN ('shown', 'chosen', 'rejected')),
     score REAL NOT NULL,
     breakdown TEXT NOT NULL CHECK (json_valid(breakdown)),
     rare INTEGER NOT NULL CHECK (rare IN (0, 1))
   );
   CREATE INDEX outfits_date ON outfits (date, position) WHERE deleted_at IS NULL;
   CREATE TABLE outfit_items (
     outfit_id TEXT NOT NULL REFERENCES outfits (id),
     slot TEXT NOT NULL CHECK (slot <> ''),
     garment_id TEXT NOT NULL REFERENCES garments (id),
     PRIMARY KEY (outfit_id, slot)
   );
   CREATE INDEX outfit_items_garment ON outfit_items (garment_id);
   CREATE TABLE wears (
     id TEXT PRIMARY KEY NOT NULL CHECK (id <> ''),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER,
     date TEXT NOT NULL,
     outfit_id TEXT NOT NULL REFERENCES outfits (id),
     weather TEXT CHECK (weather IS NULL OR json_valid(weather))
   );
   CREATE UNIQUE INDEX wears_date ON wears (date) WHERE deleted_at IS NULL;
   CREATE TABLE weather_cache (
     date TEXT PRIMARY KEY NOT NULL,
     place TEXT NOT NULL,
     fetched_at INTEGER NOT NULL,
     weather TEXT NOT NULL CHECK (json_valid(weather))
   );`,

  // The cutout lab is gone, and with it the launch counter that only its data check used.
  `DROP TABLE lab_items;
   DROP TABLE meta;`,

  // At most one rating per wear. Scores are 1 to 5.
  `CREATE TABLE ratings (
     id TEXT PRIMARY KEY NOT NULL CHECK (id <> ''),
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted_at INTEGER,
     wear_id TEXT NOT NULL REFERENCES wears (id),
     look INTEGER NOT NULL CHECK (look BETWEEN 1 AND 5),
     feel INTEGER NOT NULL CHECK (feel BETWEEN 1 AND 5),
     comfort INTEGER NOT NULL CHECK (comfort BETWEEN 1 AND 5),
     warmth TEXT NOT NULL CHECK (warmth IN ('cold', 'right', 'hot')),
     note TEXT NOT NULL DEFAULT ''
   );
   CREATE UNIQUE INDEX ratings_wear ON ratings (wear_id) WHERE deleted_at IS NULL;`,

  // Every change to a synced table lands in the outbox within its own transaction, whichever code
  // made it. version tells an upload whether the row changed again in the meantime.
  // An outfit is written together with its items, which never change, so they need no trigger.
  `CREATE TABLE outbox (
     kind TEXT NOT NULL CHECK (kind IN ('garments', 'garment_photos', 'outfits', 'wears', 'ratings')),
     row_id TEXT NOT NULL,
     version INTEGER NOT NULL DEFAULT 1,
     attempts INTEGER NOT NULL DEFAULT 0,
     next_at INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (kind, row_id)
   );
   CREATE TABLE sync_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
   ${['garments', 'garment_photos', 'outfits', 'wears', 'ratings']
     .map(
       (kind) => `
   INSERT INTO outbox (kind, row_id) SELECT '${kind}', id FROM ${kind};
   ${['INSERT', 'UPDATE']
     .map(
       (event) => `
   CREATE TRIGGER ${kind}_${event.toLowerCase()}_outbox AFTER ${event} ON ${kind} BEGIN
     INSERT INTO outbox (kind, row_id) VALUES ('${kind}', NEW.id)
       ON CONFLICT (kind, row_id) DO UPDATE SET version = version + 1, attempts = 0, next_at = 0;
   END;`,
     )
     .join('')}`,
     )
     .join('')}`,

  // Occasions are tags: a garment may be for work and for going out. None means untagged.
  `ALTER TABLE garments ADD COLUMN occasions TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(occasions));`,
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
