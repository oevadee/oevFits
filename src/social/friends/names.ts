/** What to call somebody: their name, or else their username. */
export const nameOf = (person: { username: string; displayName: string }): string =>
  person.displayName.trim() || `@${person.username}`;
