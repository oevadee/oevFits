/** Usernames are what friends find each other by. The cloud checks the same rules. */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
const ALLOWED = /^[a-z0-9_.]+$/;

/** As it is stored: lowercase, without spaces or a leading @. */
export const cleanUsername = (typed: string): string => typed.trim().replace(/^@+/, '').toLowerCase();

/** What is wrong with a username, in words for the screen. Null when it can be claimed. */
export function usernameProblem(typed: string): string | null {
  const name = cleanUsername(typed);
  if (name.length < USERNAME_MIN) return `At least ${USERNAME_MIN} characters.`;
  if (name.length > USERNAME_MAX) return `At most ${USERNAME_MAX} characters.`;
  if (!ALLOWED.test(name)) return 'Only letters a to z, digits, _ and .';
  return null;
}

/** A search starts once this much is typed. */
export const SEARCH_MIN = 3;
