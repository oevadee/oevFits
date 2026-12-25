import { Loading, Page, type PageProps } from 'oev-design-system/web';

import { useCloset } from '../closet';
import { Failed } from './Problem';

/** The page while the wardrobe loads, or why it did not. */
export function ClosetLoading(page: Pick<PageProps, 'title' | 'back'>) {
  const { error, reload } = useCloset();
  return (
    <Page {...page}>
      {error ? <Failed title="Couldn’t load your wardrobe" onRetry={reload} /> : <Loading label="Loading your wardrobe…" />}
    </Page>
  );
}
