import { useCloset } from '../closet';

/** While the wardrobe loads, or why it did not. */
export function Loading() {
  const { error, reload } = useCloset();
  if (error) return <p className="page error">Couldn't load your wardrobe. <button className="link" onClick={reload}>Retry</button></p>;
  return <p className="page muted">Loading…</p>;
}
