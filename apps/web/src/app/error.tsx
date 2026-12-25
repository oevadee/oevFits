'use client';

import { EmptyState } from 'oev-design-system/web';
import { useEffect } from 'react';

/** In place of a page that broke. The bar stays. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <EmptyState title="Could not open this page" body="Check your connection and try again." action={{ label: 'Try again', onPress: retry }} />;
}
