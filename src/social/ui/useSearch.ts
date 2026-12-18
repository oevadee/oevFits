import { useEffect, useState } from 'react';

import { CloudCallError, type CloudCallProblem } from '@/sync';

import { searchAccounts, type SearchHit } from '../friends/api';
import { cleanUsername, SEARCH_MIN } from '../username';

const WAIT = 250;

export type Search = { hits: SearchHit[]; searching: boolean; problem: CloudCallProblem | null; ready: boolean };

/** Suggestions for what is typed, from three letters on. Only the answer to the newest text counts. */
export function useSearch(typed: string, version = 0): Search {
  const query = cleanUsername(typed);
  const ready = query.length >= SEARCH_MIN;
  const [result, setResult] = useState<{ query: string; hits: SearchHit[]; problem: CloudCallProblem | null } | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    const timer = setTimeout(() => {
      searchAccounts(query).then(
        (hits) => active && setResult({ query, hits, problem: null }),
        (error: unknown) =>
          active && setResult({ query, hits: [], problem: error instanceof CloudCallError ? error.problem : 'unavailable' }),
      );
    }, WAIT);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, ready, version]);

  if (!ready) return { hits: [], searching: false, problem: null, ready };
  const current = result?.query === query ? result : null;
  return { hits: current?.hits ?? result?.hits ?? [], searching: !current, problem: current?.problem ?? null, ready };
}
