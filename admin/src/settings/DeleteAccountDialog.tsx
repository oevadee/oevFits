import { Button } from 'oev-design-system/web';
import { useEffect, useRef } from 'react';

/** Asks before an account goes, and with more than one app also how much of it. As on the iPhone. */
export function DeleteAccountDialog({ others, onDelete, onClose }: {
  /** Null when there was no answer: the server then keeps a login that another app uses. */
  others: string[] | null;
  onDelete: (everywhere: boolean) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const names = others?.join(' and ');
  return (
    <dialog ref={dialog} className="oev-dialog" aria-labelledby="delete-account" onClose={onClose} onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="oev-dialog-content">
        <h2 id="delete-account" className="oev-heading">Delete your account?</h2>
        <p className="oev-muted">Your clothes, photos, outfits and ratings are deleted from the cloud for good. What is on your iPhone stays on it.</p>
        {names && <p className="oev-muted">You use this login for {names} too. Keep it there, or delete everything?</p>}
        <Button variant="secondary" label="Cancel" autoFocus onPress={onClose} />
        <Button variant="danger" label={names ? 'Delete only oevFits' : 'Delete account'} onPress={() => onDelete(false)} />
        {names && <Button variant="danger" label={`Delete ${names} too`} onPress={() => onDelete(true)} />}
      </div>
    </dialog>
  );
}
