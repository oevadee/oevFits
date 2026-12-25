import { useCallback, useEffect, useState } from 'react';

import type { CloudCallProblem } from '@/sync';

import { problemOf } from '../problems';
import * as api from './api';
import type { Post } from './api';
import { getFeed, removePost, updatePost, type PostPatch } from './feed';

export type PostLoad = {
  /** Undefined while loading, null when it is gone or may not be seen. */
  post: Post | null | undefined;
  /** Why the last attempt failed. A post shown from the feed stays. */
  problem: CloudCallProblem | null;
  retry: () => void;
  /** Changes the post here and in the feed. */
  update: (patch: PostPatch) => void;
};

type Loaded = { id: string; post: Post | null | undefined; problem: CloudCallProblem | null };

const fromFeed = (id: string): Loaded => ({ id, post: getFeed().posts.find((post) => post.id === id), problem: null });

/**
 * One post: at once from the feed when it is there, then as the cloud says. Only the answer for the
 * current id counts. A post the cloud no longer shows leaves the feed too, which is fetched the same way.
 */
export function usePost(id: string): PostLoad {
  const [loaded, setLoaded] = useState<Loaded>(() => fromFeed(id));
  const [attempt, setAttempt] = useState(0);
  let current = loaded;
  if (loaded.id !== id) {
    // Another post: starts again, before anything of the old one shows.
    current = fromFeed(id);
    setLoaded(current);
  }

  useEffect(() => {
    let active = true;
    api.fetchPost(id).then(
      (post) => {
        if (!active) return;
        setLoaded({ id, post, problem: null });
        if (post) updatePost(id, post);
        else removePost(id);
      },
      (error: unknown) => {
        if (active) setLoaded((old) => ({ ...old, problem: problemOf(error) }));
      },
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const retry = useCallback(() => {
    setLoaded((old) => ({ ...old, problem: null }));
    setAttempt((value) => value + 1);
  }, []);

  const update = useCallback(
    (patch: PostPatch) => {
      setLoaded((old) => {
        if (!old.post) return old;
        return { ...old, post: { ...old.post, ...(typeof patch === 'function' ? patch(old.post) : patch) } };
      });
      updatePost(id, patch);
    },
    [id],
  );

  return { post: current.post, problem: current.problem, retry, update };
}
