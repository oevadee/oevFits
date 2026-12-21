import { useEffect, useRef, useState } from 'react';

import { displayName } from '@/wardrobe/categories';
import type { Status } from '@/wardrobe/types';

import { useCloset } from '../closet';
import type { Garment } from '../cloud/closet';
import { deletePiece, updatePiece } from '../cloud/editPiece';
import { Link } from '../router';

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
  const dialog = useRef<HTMLDialogElement>(null);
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
    dialog.current?.close();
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
        <label className="check laundry">
          <span className="grow">
            <strong>In laundry</strong>
            <span className="small">Left out of outfits until it is back</span>
          </span>
          <input type="checkbox" role="switch" checked={status === 'laundry'} disabled={busy} onChange={(event) => setStatus(event.target.checked ? 'laundry' : 'available')} />
        </label>
      )}
      <div className="piece-actions">
        <Link href={`/wardrobe/edit/${garment.id}`} className="button small-button">Edit</Link>
        <button className="button ghost small-button" disabled={busy} onClick={() => setStatus(archived ? 'available' : 'archived')}>{archived ? 'Restore' : 'Archive'}</button>
        <button className="button ghost small-button danger" disabled={busy} onClick={() => dialog.current?.showModal()}>Delete</button>
      </div>
      {error && <p className="error small" role="alert">{error}</p>}
      <dialog ref={dialog} className="card confirm-dialog" aria-labelledby="delete-title">
        <h2 id="delete-title" className="title-s">Delete {displayName(garment)}?</h2>
        <p className="muted">Its photos and details are removed for good, on your phone too. Archive it instead to keep them.</p>
        <div className="toolbar">
          <button className="button ghost" autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="button destructive" onClick={remove}>Delete</button>
        </div>
      </dialog>
    </div>
  );
}
