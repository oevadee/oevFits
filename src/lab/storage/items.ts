import type { SqlDb, SqlValue } from '@/db/sql';

import type { LabItem } from '../types';

export type LabItemPatch = Partial<Pick<LabItem, 'verdict' | 'note' | 'scenario'>>;

const COLUMNS = {
  id: 'id',
  createdAt: 'created_at',
  scenario: 'scenario',
  verdict: 'verdict',
  note: 'note',
  format: 'format',
  cutoutPath: 'cutout_path',
  thumbnailPath: 'thumbnail_path',
  originalPath: 'original_path',
  width: 'width',
  height: 'height',
  pngBytes: 'png_bytes',
  webpBytes: 'webp_bytes',
  webpKeptAlpha: 'webp_kept_alpha',
  instanceCount: 'instance_count',
  analyzeMs: 'analyze_ms',
  renderMs: 'render_ms',
} as const satisfies Record<keyof LabItem, string>;

const FIELDS = Object.keys(COLUMNS) as (keyof LabItem)[];
const SELECT = `SELECT ${FIELDS.map((f) => `${COLUMNS[f]} AS ${f}`).join(', ')} FROM lab_items`;
const INSERT = `INSERT INTO lab_items (${FIELDS.map((f) => COLUMNS[f]).join(', ')})
  VALUES (${FIELDS.map(() => '?').join(', ')})`;

type LabItemRow = Omit<LabItem, 'webpKeptAlpha'> & { webpKeptAlpha: number | null };

function toSql(value: LabItem[keyof LabItem]): SqlValue {
  return typeof value === 'boolean' ? Number(value) : value;
}

function fromRow(row: LabItemRow): LabItem {
  return { ...row, webpKeptAlpha: row.webpKeptAlpha === null ? null : row.webpKeptAlpha === 1 };
}

export async function insertItem(db: SqlDb, item: LabItem): Promise<void> {
  await db.runAsync(INSERT, FIELDS.map((f) => toSql(item[f])));
}

/** Returns false when there is no such item. */
export async function updateItem(db: SqlDb, id: string, patch: LabItemPatch): Promise<boolean> {
  const { changes } = await db.runAsync(
    `UPDATE lab_items SET
       verdict = COALESCE(?, verdict),
       note = COALESCE(?, note),
       scenario = COALESCE(?, scenario)
     WHERE id = ?`,
    [patch.verdict ?? null, patch.note ?? null, patch.scenario ?? null, id],
  );
  return changes > 0;
}

/** Returns false when there is no such item. */
export async function deleteItem(db: SqlDb, id: string): Promise<boolean> {
  const { changes } = await db.runAsync('DELETE FROM lab_items WHERE id = ?', [id]);
  return changes > 0;
}

/** Newest first. */
export async function selectItems(db: SqlDb): Promise<LabItem[]> {
  const rows = await db.getAllAsync<LabItemRow>(
    `${SELECT} ORDER BY created_at DESC, rowid DESC`,
    [],
  );
  return rows.map(fromRow);
}

export async function selectItem(db: SqlDb, id: string): Promise<LabItem | null> {
  const row = await db.getFirstAsync<LabItemRow>(`${SELECT} WHERE id = ?`, [id]);
  return row && fromRow(row);
}
