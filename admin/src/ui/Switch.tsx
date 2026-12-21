/** An on/off switch with its words beside it. The whole row can be clicked. */
export function Switch({ label, note, on, disabled = false, onChange }: {
  label: string; note?: string | null; on: boolean; disabled?: boolean; onChange: (on: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch-row" disabled={disabled} onClick={() => onChange(!on)}>
      <span className="grow">{label}{note && <span className="small muted switch-note">{note}</span>}</span>
      <span className={on ? 'switch on' : 'switch'} aria-hidden="true" />
    </button>
  );
}
