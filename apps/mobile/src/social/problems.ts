import { CloudCallError, type CloudCallProblem } from '@/sync';

/** What a failed call means for the person, in a sentence. */
export const PROBLEM_WORDS: Record<CloudCallProblem, string> = {
  offline: 'No connection. Friends need the internet.',
  'signed-out': 'Sign in again to see your friends.',
  unavailable: 'The cloud does not answer right now. Try again in a moment.',
};

/** Why a cloud call failed. Anything that is not a cloud call error counts as `otherwise`. */
export function problemOf(error: unknown): CloudCallProblem;
export function problemOf<T>(error: unknown, otherwise: T): CloudCallProblem | T;
export function problemOf(error: unknown, otherwise: unknown = 'unavailable'): unknown {
  return error instanceof CloudCallError ? error.problem : otherwise;
}

/** Why a cloud call failed, in a sentence. */
export const wordsFor = (error: unknown): string => PROBLEM_WORDS[problemOf(error)];
