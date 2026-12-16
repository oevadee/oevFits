/** A list of listeners for "something was saved". */
export function createChanges() {
  const listeners = new Set<() => void>();
  return {
    /** Calls `listener` after every change. Returns the unsubscribe function. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify(): void {
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch (error) {
          // The change is already saved, so a broken listener must not make it look failed.
          console.error(error);
        }
      }
    },
  };
}
