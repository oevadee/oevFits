import { DEFAULT_OUTFIT_COUNT, OUTFIT_COUNTS } from '@oevfits/core/outfits/today/counts';
import { tasteLines, type TasteLine } from '@oevfits/core/taste/summary';
import { Button, Card, Loading, Segmented, Switch } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { useCloset } from '../closet';
import { countRejected, restoreRejected } from '../cloud/rejected';
import { historyOf, type Snapshot } from '../plan/cloudStore';
import { useProfile } from '../profile';
import { Problem } from '../ui/Problem';
import type { useLoad } from '../useLoad';

type History = ReturnType<typeof useLoad<Snapshot>>;
const COUNTS = OUTFIT_COUNTS.map((count) => ({ value: String(count), label: String(count) }));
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
    <Card title="Today">
      <p className="muted small">Outfits to choose from each day</p>
      <Segmented label="Outfits to choose from each day" options={COUNTS} value={String(count)} onChange={(value) => {
        setProblem(null);
        change(() => ({ outfit_count: Number(value) })).catch(() => setProblem(NOT_SAVED));
      }} />
      {rejected > 0 && (
        <div className="actions-row">
          <span className="small muted">You said “Not for me” to {rejected} {rejected === 1 ? 'outfit' : 'outfits'}.</span>
          <Button variant="secondary" small label={rejected === 1 ? 'Bring it back' : 'Bring them back'} loading={busy} onPress={() => void restore()} />
        </div>
      )}
      {problem && <Problem text={problem} />}
    </Card>
  );
}

export function OccasionsCard() {
  const { profile, change } = useProfile();
  const [failed, setFailed] = useState(false);
  return (
    <Card title="Occasions">
      <Switch label="Use occasions" note="Tag clothes for work, sport, going out and more, then pick today's occasion above the outfits."
        value={profile?.occasions_enabled === true} onChange={(on) => {
          setFailed(false);
          change(() => ({ occasions_enabled: on })).catch(() => setFailed(true));
        }} />
      {failed && <Problem text={NOT_SAVED} />}
    </Card>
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
    <Card title="Your taste">
      {error ? <Problem text="Your taste could not be read." onRetry={reload} />
        : !lines ? <Loading label="Reading your taste…" />
          : lines.map(({ text, muted }) => <p key={text} className={muted ? 'muted small' : undefined}>{text}</p>)}
    </Card>
  );
}
