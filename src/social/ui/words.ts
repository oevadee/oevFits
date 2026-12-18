import type { CloudCallProblem } from '@/sync';

/** What a failed call means for the person, in a sentence. */
export const PROBLEM_WORDS: Record<CloudCallProblem, string> = {
  offline: 'No connection. Friends need the internet.',
  'signed-out': 'Sign in again to see your friends.',
  unavailable: 'The cloud does not answer right now. Try again in a moment.',
};
