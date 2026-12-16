/** Hermes has no crypto.randomUUID. Time plus randomness is unique enough for one phone. */
export function createId(now: number): string {
  const random = Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36));
  return `${now.toString(36)}-${random.join('')}`;
}
