import { type AnchorHTMLAttributes, type MouseEvent, useEffect, useState } from 'react';

/** A small router on the History API: every page of the site is one path. */
const EVENT = 'oevfits:navigate';

/** The question to ask before leaving a page with unsaved changes. */
let guard: string | null = null;
const mayLeave = () => guard === null || window.confirm(guard);

/** Asks `question` before another page opens, until the returned function is called. */
export function guardLeaving(question: string): () => void {
  const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
  guard = question;
  window.addEventListener('beforeunload', onUnload);
  return () => {
    guard = null;
    window.removeEventListener('beforeunload', onUnload);
  };
}

export function navigate(path: string, replace = false) {
  if (path === window.location.pathname || !mayLeave()) return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo(0, 0);
}

export function usePath(): string {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    let shown = window.location.pathname;
    const update = () => {
      shown = window.location.pathname;
      setPath(shown);
    };
    const onBack = () => {
      if (window.location.pathname === shown) return;
      if (mayLeave()) update();
      // The browser has already moved, so it goes back to the page that stays open.
      else window.history.pushState(null, '', shown);
    };
    window.addEventListener('popstate', onBack);
    window.addEventListener(EVENT, update);
    return () => {
      window.removeEventListener('popstate', onBack);
      window.removeEventListener(EVENT, update);
    };
  }, []);
  return path;
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/** A plain link that changes the page without reloading it. Cmd/Ctrl-click still opens a new tab. */
export function Link({ href, onClick, ...rest }: LinkProps) {
  const go = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  };
  return <a href={href} onClick={go} {...rest} />;
}
