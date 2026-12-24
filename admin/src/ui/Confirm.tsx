import { Button, ConfirmDialog } from 'oev-design-system/web';
import { useState } from 'react';

type Props = {
  /** What the button says. */
  label: string;
  /** For screen readers, where the same button stands on several rows. */
  about?: string;
  /** Asked before anything happens. */
  title: string;
  message?: string;
  /** What goes ahead with it. */
  yes: string;
  disabled?: boolean;
  onConfirm: () => void;
};

/** A quiet button that asks before doing something that cannot be undone. */
export function Confirm({ label, about, title, message, yes, disabled = false, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant="quiet" small label={label} aria-label={about} disabled={disabled} onPress={() => setAsking(true)} />
      <ConfirmDialog open={asking} title={title} message={message} confirmLabel={yes} destructive
        onConfirm={() => { setAsking(false); onConfirm(); }} onCancel={() => setAsking(false)} />
    </>
  );
}
