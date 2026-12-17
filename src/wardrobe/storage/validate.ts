/** Checks for values from a backup file, which may be damaged or made by someone else. */

export type Fields = Record<string, unknown>;

export function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Ids become folder names, so they must not be able to leave their folder. */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

/** In ms. Not in the far future either: such a garment could never be updated by a restore again. */
export function isTime(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) < 32_503_680_000_000;
}

export function isDate(value: unknown): value is string {
  return (
    typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  );
}

/** A width or height in px. */
export function isSize(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= 100_000;
}

/** A relative path inside `root`, made of plain names only. */
export function isPathIn(
  root: string, value: unknown, extensions: readonly string[],
): value is string {
  if (typeof value !== 'string' || value.length > 300) return false;
  const parts = value.split('/');
  return (
    parts.length > 2 && parts[0] === root &&
    parts.every((part) => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part)) &&
    extensions.some((extension) => value.endsWith(`.${extension}`))
  );
}

type Paths = { cutoutPath: string; thumbnailPath: string; originalPath: string };

/** The three files and the size of a photo, or null when one of them cannot be used. */
export function toPhoto(root: string, value: Fields): (Paths & { width: number; height: number }) | null {
  const { cutoutPath, thumbnailPath, originalPath, width, height } = value;
  if (
    !isPathIn(root, cutoutPath, ['webp', 'png']) || !isPathIn(root, thumbnailPath, ['png']) ||
    !isPathIn(root, originalPath, ['jpg']) || !isSize(width) || !isSize(height)
  ) return null;
  return { cutoutPath, thumbnailPath, originalPath, width, height };
}

/** Reads a list, leaving out what cannot be used. Of two with the same id, the newest counts. */
export function toEntries<T extends { id: string; updatedAt?: number }>(
  value: unknown, parse: (entry: Fields) => T | null,
): { entries: T[]; unreadable: number } {
  const entries = new Map<string, T>();
  let unreadable = 0;
  for (const item of Array.isArray(value) ? value : []) {
    const entry = isFields(item) ? parse(item) : null;
    if (!entry) {
      unreadable += 1;
      continue;
    }
    const other = entries.get(entry.id);
    if (!other || (entry.updatedAt ?? 0) > (other.updatedAt ?? 0)) entries.set(entry.id, entry);
  }
  return { entries: [...entries.values()], unreadable };
}
