import { useEffect, useState } from 'react';

import { DEFAULT_OUTFIT_COUNT, OUTFIT_COUNTS } from '@/outfits/today/counts';
import { tasteLines, type TasteLine } from '@/taste/summary';

import { useCloset } from '../closet';
import { countRejected, restoreRejected } from '../cloud/rejected';
import { historyOf, type Snapshot } from '../plan/cloudStore';
import { useProfile } from '../profile';
import { Switch } from '../ui/Switch';
import type { useLoad } from '../useLoad';

type History = ReturnType<typeof useLoad<Snapshot>>;
const NOT_SAVED = 'That was not saved. Check your connection and try again.';

/** How many outfits a day, and taking back "Not for me". */
export function TodayCard({ history }: { history: History }) {
  const { profile, change } = useProfile();
  const { reload: reloadCloset } = useCloset();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const count = profile?.outfit_count ?? DEFAULT_OUTFIT_COUNT;
  const rejected = history.data ? countRejected(history.data) : 0;

  const restore = async () => {
    setBusy(true);
    setProblem(null);
    await restoreRejected().catch(() => setProblem('That did not work. Try again.'));
    // Also after a failure: some may be back.
    history.reload();
    reloadCloset();
    setBusy(false);
  };

  return (
    <section className="card stack-s">
      <h2 className="title-s">Today</h2>
      <p className="muted small">Outfits to choose from each day. A lower number starts with the next set of outfits.</p>
      <div className="segmented" role="group" aria-label="Outfits to choose from each day">
        {OUTFIT_COUNTS.map((option) => (
          <button key={option} className={option === count ? 'chip active' : 'chip'} aria-pressed={option === count} onClick={() => {
            if (option === count) return;
            setProblem(null);
            change(() => ({ outfit_count: option })).catch(() => setProblem(NOT_SAVED));
          }}>{option}</button>
        ))}
      </div>
      {rejected > 0 && (
        <div className="actions-row">
          <span className="small muted">You said “Not for me” to {rejected} {rejected === 1 ? 'outfit' : 'outfits'}.</span>
          <button className="button ghost small-button" disabled={busy} onClick={() => void restore()}>
            {busy ? 'Bringing back…' : rejected === 1 ? 'Bring it back' : 'Bring them back'}
          </button>
        </div>
      )}
      {problem && <p className="error small" role="alert">{problem}</p>}
    </section>
  );
}

export function OccasionsCard() {
  const { profile, change } = useProfile();
  const [failed, setFailed] = useState(false);
  return (
    <section className="card stack-s">
      <Switch label="Occasions" note="Tag clothes for work, sport, going out and more, then pick today's occasion above the outfits."
        on={profile?.occasions_enabled === true} onChange={(on) => {
          setFailed(false);
          change(() => ({ occasions_enabled: on })).catch(() => setFailed(true));
        }} />
      {failed && <p className="error small" role="alert">{NOT_SAVED}</p>}
    </section>
  );
}

/** What the taste model learned from what was worn, rated and turned down. */
export function TasteCard({ history: { data, error, reload } }: { history: History }) {
  const [lines, setLines] = useState<TasteLine[] | null>(null);
  useEffect(() => {
    if (!data) return;
    // Let the page draw first: this fits the model again for every day.
    const timer = setTimeout(() => setLines(tasteLines(historyOf(data))), 0);
    return () => clearTimeout(timer);
  }, [data]);
  return (
    <section className="card stack-s">
      <h2 className="title-s">Your taste</h2>
      {error ? <p className="error small">Your taste could not be read. <button className="link" onClick={reload}>Retry</button></p>
        : !lines ? <p className="muted small">Reading your taste…</p>
          : lines.map(({ text, muted }) => <p key={text} className={muted ? 'muted small' : undefined}>{text}</p>)}
    </section>
  );
}
