import { Loading } from 'oev-design-system/web';

import { useCloset } from '../closet';
import { Failed } from './Problem';

/** While the wardrobe loads, or why it did not. */
export function ClosetLoading() {
  const { error, reload } = useCloset();
  return (
    <div className="page">
      {error ? <Failed title="Couldn’t load your wardrobe" onRetry={reload} /> : <Loading label="Loading your wardrobe…" />}
    </div>
  );
}
