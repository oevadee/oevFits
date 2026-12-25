import { Button, ConfirmDialog, Sheet } from 'oev-design-system/web';

const WHAT = 'Your clothes, photos, outfits and ratings are deleted from the cloud for good. What is on your iPhone stays on it.';

/** Asks before an account goes, and with more than one app also how much of it. As on the iPhone. */
export function DeleteAccountDialog({ others, onDelete, onClose }: {
  /** Null when there was no answer: the server then keeps a login that another app uses. */
  others: string[] | null;
  onDelete: (everywhere: boolean) => void;
  onClose: () => void;
}) {
  if (!others?.length) {
    return (
      <ConfirmDialog open title="Delete your account?" message={WHAT} confirmLabel="Delete account" destructive
        onConfirm={() => onDelete(false)} onCancel={onClose} />
    );
  }
  const names = others.join(' and ');
  return (
    <Sheet title="Delete your account?" onClose={onClose}>
      <p className="oev-muted">{WHAT}</p>
      <p className="oev-muted">You use this login for {names} too. Keep it there, or delete everything?</p>
      <Button variant="secondary" label="Cancel" onPress={onClose} />
      <Button variant="danger" label="Delete only oevFits" onPress={() => onDelete(false)} />
      <Button variant="danger" label={`Delete ${names} too`} onPress={() => onDelete(true)} />
    </Sheet>
  );
}
