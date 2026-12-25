import { displayName } from '@oevfits/core/wardrobe/categories';
import type { Status } from '@oevfits/core/wardrobe/types';
import { Button, buttonClass, ConfirmDialog, Switch } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { useCloset } from '../closet';
import type { Garment } from '../cloud/closet';
import { deletePiece, updatePiece } from '../cloud/editPiece';
import { Link } from '../router';
import { Problem } from '../ui/Problem';

/**
 * In laundry, Edit, Archive and Delete, as on the phone's garment page. Give it the garment's id as
 * `key`, so that a problem or a busy button never carries over. `onChanged` runs before the wardrobe
 * reloads, with whether the piece is still there.
 */
export function PieceActions({ garment, onChanged }: { garment: Garment; onChanged: (isThere: boolean) => void }) {
  const { userId, reload } = useCloset();
  // What was saved shows at once, and stays until the wardrobe has reloaded.
  const [pending, setPending] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const status = pending ?? garment.status;
  const archived = status === 'archived';
  useEffect(() => setPending(null), [garment]);

  const act = async (change: () => Promise<boolean>, problem: string) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await change());
      reload();
    } catch {
      setPending(null);
      setError(problem);
    }
    setBusy(false);
  };

  const setStatus = (next: Status) => {
    setPending(next);
    void act(() => updatePiece(garment.id, { status: next }), 'Your change was not saved. Check your connection and try again.');
  };

  const remove = () => {
    setAsking(false);
    void act(async () => {
      await deletePiece(userId, garment.id);
      return false;
    }, 'This piece was not deleted. Check your connection and try again.');
  };

  return (
    <div className="stack-s">
      {archived ? (
        <p className="muted small">Archived. It stays out of your wardrobe until you restore it.</p>
      ) : (
        <Switch label="In laundry" note="Left out of outfits until it is back" value={status === 'laundry'} disabled={busy}
          onChange={(on) => setStatus(on ? 'laundry' : 'available')} />
      )}
      <div className="piece-actions">
        <Link href={`/wardrobe/edit/${garment.id}`} className={buttonClass({ variant: 'soft', small: true })}>Edit</Link>
        <Button variant="secondary" small label={archived ? 'Restore' : 'Archive'} disabled={busy} onPress={() => setStatus(archived ? 'available' : 'archived')} />
        <Button variant="danger" small label="Delete" disabled={busy} onPress={() => setAsking(true)} />
      </div>
      {error && <Problem text={error} />}
      <ConfirmDialog open={asking} title={`Delete ${displayName(garment)}?`} confirmLabel="Delete" destructive
        message="Its photos and details are removed for good, on your phone too. Archive it instead to keep them."
        onConfirm={remove} onCancel={() => setAsking(false)} />
    </div>
  );
}
