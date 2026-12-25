'use client';

import NextLink from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ComponentProps, useCallback, useEffect, useRef } from 'react';

// The router of Next.js has no question of its own before a page with unsaved changes is left.
import { guardLeaving, mayLeave } from './leaveGuard';

/** Guards the page while `changed`. Call what it returns before leaving after a save. */
export function useLeaveGuard(changed: boolean): () => void {
  const release = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!changed) return;
    release.current = guardLeaving('Discard your changes? They have not been saved.');
    return () => release.current();
  }, [changed]);
  return useCallback(() => release.current(), []);
}

export function useNavigate(): (path: string, replace?: boolean) => void {
  const { push, replace: swap } = useRouter();
  const current = usePathname();
  return useCallback((path, replace = false) => {
    if (path === current || !mayLeave()) return;
    if (replace) swap(path);
    else push(path);
  }, [current, push, swap]);
}

/** A link that changes the page without reloading it, and asks about unsaved changes first. */
export function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} onNavigate={(event) => { if (!mayLeave()) event.preventDefault(); }} />;
}
