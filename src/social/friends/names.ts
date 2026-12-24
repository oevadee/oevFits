import { avatarUrl } from '@/sync';

import type { Person } from './api';

/** What to call somebody: their name, or else their username. */
export const nameOf = (person: { username: string; displayName: string }): string =>
  person.displayName.trim() || `@${person.username}`;

/** For the design system's `Avatar`. The colour behind the letter is the same in every oev app. */
export const avatarOf = (person: Person) => ({
  name: nameOf(person),
  url: person.avatarPath && avatarUrl(person.avatarPath),
  cacheKey: person.avatarPath ?? undefined,
  seed: person.userId,
});
