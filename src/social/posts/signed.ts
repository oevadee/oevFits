import { useEffect, useState } from 'react';

import { postFiles } from '@/sync';

/** Signed links last a day. They are asked for again well before that. */
const FRESH_FOR = 12 * 60 * 60 * 1000;
const links = new Map<string, { url: string; at: number }>();
const pending = new Map<string, Promise<void>>();

async function sign(paths: string[]): Promise<void> {
  const now = Date.now();
  const missing = paths.filter((path) => {
    const known = links.get(path);
    return (!known || now - known.at > FRESH_FOR) && !pending.has(path);
  });
  if (missing.length > 0) {
    const request = postFiles.sign(missing).then((signed) => {
      for (const [path, url] of signed) links.set(path, { url, at: Date.now() });
    });
    for (const path of missing) pending.set(path, request);
    try {
      await request;
    } finally {
      for (const path of missing) pending.delete(path);
    }
  }
  await Promise.all(paths.map((path) => pending.get(path)));
}

/** Links to files of posts, by path. A path appears once its link is there. */
export function useSignedUrls(paths: readonly string[]): { urls: ReadonlyMap<string, string>; failed: boolean; retry: () => void } {
  const key = paths.join('\n');
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; failed: boolean; version: number }>({ key: '', failed: false, version: 0 });

  useEffect(() => {
    let active = true;
    const list = key ? key.split('\n') : [];
    sign(list).then(
      () => active && setState((old) => ({ key, failed: false, version: old.version + 1 })),
      () => active && setState((old) => ({ key, failed: true, version: old.version + 1 })),
    );
    return () => {
      active = false;
    };
  }, [key, attempt]);

  const urls = new Map<string, string>();
  for (const path of paths) {
    const known = links.get(path);
    if (known) urls.set(path, known.url);
  }
  return { urls, failed: state.key === key && state.failed, retry: () => setAttempt((value) => value + 1) };
}

/** For tests. */
export function resetSignedUrls(): void {
  links.clear();
  pending.clear();
}
