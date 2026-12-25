/** The question to ask before the page is left, and where the browser was when it was set. */
let guard: { question: string; address: string; state: unknown } | null = null;
export const mayLeave = () => guard === null || window.confirm(guard.question);

/** Back and forward. The browser has already moved, so it goes back to the page that stays open. */
function onBack(event: PopStateEvent) {
  if (!guard || mayLeave()) return;
  event.stopImmediatePropagation(); // Next.js would open the other page.
  // With the state that Next.js had put there, or it would take this for another page.
  window.history.pushState(guard.state, '', guard.address);
}

/** A browser calls the listeners of a window in the order they were added, so this has to come before Next.js adds its own. */
export const listenForBack = () => window.addEventListener('popstate', onBack);

const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();

/** Asks `question` before another page opens, until the returned function is called. */
export function guardLeaving(question: string): () => void {
  guard = { question, address: window.location.href, state: window.history.state };
  window.addEventListener('beforeunload', onUnload);
  return () => {
    guard = null;
    window.removeEventListener('beforeunload', onUnload);
  };
}
