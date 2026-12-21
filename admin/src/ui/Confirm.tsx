import { useState } from 'react';

type Props = {
  /** What the first click says. */
  label: string;
  /** Asked before anything happens. */
  question: string;
  /** What goes ahead with it. */
  yes: string;
  disabled?: boolean;
  onConfirm: () => void;
};

/** A quiet button that asks once, in place, before doing something that cannot be undone. */
export function Confirm({ label, question, yes, disabled = false, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="link small" disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="confirm" role="group" aria-label={question}>
      {question}
      <button type="button" className="link danger" disabled={disabled} onClick={() => { setAsking(false); onConfirm(); }}>{yes}</button>
      <button type="button" className="link" autoFocus onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}
