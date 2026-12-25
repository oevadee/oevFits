import { Directory, File, Paths } from 'expo-file-system';

/** Absolute URI for a stored path. Never save the result: the app's folder moves on reinstall. */
export function resolveUri(relativePath: string): string {
  return new File(Paths.document, relativePath).uri;
}

/** How many of these stored files are gone. */
export function countMissing(relativePaths: string[]): number {
  return relativePaths.filter((path) => !new File(Paths.document, path).exists).length;
}

/** Deletes a folder in the document directory. Never throws: a leftover file is harmless. */
export function removeStoredDir(relativePath: string): void {
  try {
    const dir = new Directory(Paths.document, relativePath);
    if (dir.exists) dir.delete();
  } catch (error) {
    console.warn(`Could not delete ${relativePath}`, error);
  }
}

/** Deletes files from the cache. Anything outside the cache is left alone. */
export function discardCacheFiles(uris: string[]): void {
  const cache = `${Paths.cache.uri.replace(/\/+$/, '')}/`;
  for (const uri of uris) {
    if (!uri.startsWith(cache)) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // iOS clears the cache by itself when space runs low.
    }
  }
}
