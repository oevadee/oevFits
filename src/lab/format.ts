/** Rounded down, so 79.6% never reads as if an 80% goal were reached. */
export function formatPercent(share: number): string {
  // The tiny extra absorbs floating point error, as in 0.29 * 100.
  return `${Math.floor(share * 100 + 1e-9)}%`;
}

export function formatBytes(bytes: number): string {
  return bytes < 1_000_000
    ? `${Math.round(bytes / 1000)} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}
