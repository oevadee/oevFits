import { useCallback, useEffect, useMemo, useState } from 'react';

import { postFiles } from '@/sync';

/** Signed links last a day. They are asked for again well before that. */
const FRESH_FOR = 12 * 60 * 60 * 1000;
const links = new Map<string, { url: string; at: number }>();
/** Per path: resolves to whether asking for its link went through. Never rejects. */
const pending = new Map<string, Promise<boolean>>();

const known = (path: string, now = Date.now()): boolean => {
  const link = links.get(path);
  return link !== undefined && now - link.at <= FRESH_FOR;
};

/**
 * Resolves to whether every link was asked for without an error. A request that fails fails only the
 * paths it asked for: the others, and whoever waits for them, are not touched.
 */
async function sign(paths: readonly string[]): Promise<boolean> {
  const now = Date.now();
  const missing = paths.filter((path) => !known(path, now) && !pending.has(path));
  if (missing.length > 0) {
    const request = postFiles.sign(missing).then(
      (signed) => {
        for (const [path, url] of signed) links.set(path, { url, at: Date.now() });
        return true;
      },
      () => false,
    );
    for (const path of missing) pending.set(path, request);
    void request.then(() => {
      for (const path of missing) if (pending.get(path) === request) pending.delete(path);
    });
  }
  const results = await Promise.all(paths.map((path) => pending.get(path) ?? true));
  return results.every(Boolean);
}

/** Links to files of posts, by path. A path appears once its link is there. */
export function useSignedUrls(paths: readonly string[]): { urls: ReadonlyMap<string, string>; failed: boolean; retry: () => void } {
  const key = paths.join('\n');
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; failed: boolean; version: number }>({ key: '', failed: false, version: 0 });

  useEffect(() => {
    let active = true;
    sign(key ? key.split('\n') : []).then((ok) => {
      if (active) setState((old) => ({ key, failed: !ok, version: old.version + 1 }));
    });
    return () => {
      active = false;
    };
  }, [key, attempt]);

  // Only a new list or a new answer makes a new map, so that whoever shows it draws again only then.
  const urls = useMemo(() => {
    const map = new Map<string, string>();
    for (const path of key ? key.split('\n') : []) {
      const link = links.get(path);
      if (link) map.set(path, link.url);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `state.version` stands for `links`, which changes outside React.
  }, [key, state.version]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { urls, failed: state.key === key && state.failed, retry };
}

/** For tests. */
export function resetSignedUrls(): void {
  links.clear();
  pending.clear();
}
