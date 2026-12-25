/**
 * Releases native sessions, but never while a call is still using one:
 * a release asked for mid-call happens as soon as the last call settles.
 */
export function createSessions(release: (sessionId: string) => unknown) {
  const active = new Map<string, number>();
  const waiting = new Set<string>();

  async function free(sessionId: string) {
    try {
      await release(sessionId);
    } catch {
      // Nothing to recover: the cache directory is cleaned by iOS anyway.
    }
  }

  return {
    async use<T>(sessionId: string, call: () => Promise<T>): Promise<T> {
      active.set(sessionId, (active.get(sessionId) ?? 0) + 1);
      try {
        return await call();
      } finally {
        const left = (active.get(sessionId) ?? 1) - 1;
        if (left > 0) active.set(sessionId, left);
        else {
          active.delete(sessionId);
          if (waiting.delete(sessionId)) void free(sessionId);
        }
      }
    },
    release(sessionId: string) {
      if (active.has(sessionId)) waiting.add(sessionId);
      else void free(sessionId);
    },
  };
}
