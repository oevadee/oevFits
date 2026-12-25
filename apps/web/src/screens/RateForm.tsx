import type { RatingInput, Score, WarmthFelt } from '@oevfits/core/ratings/types';
import { SCALES, SCORES, WARMTH } from '@oevfits/core/ratings/ui/words';
import { Button, Chip, Sheet, TextArea } from 'oev-design-system/web';
import { useState } from 'react';

import { deleteRating, NOTE_MAX, saveRating } from '../cloud/rate';
import { Confirm } from '../ui/Confirm';
import { Problem } from '../ui/Problem';
import { type Day, longDate } from './days';

type Draft = { look?: Score; feel?: Score; comfort?: Score; warmth?: WarmthFelt; note: string };

/** The phone's rating sheet: look, feel and comfort from 1 to 5, how warm it was, and a note. */
export function RateForm({ day, onDone }: { day: Day; onDone: (changed: boolean) => void }) {
  const saved = day.rating;
  const [draft, setDraft] = useState<Draft>(saved
    ? { look: saved.look as Score, feel: saved.feel as Score, comfort: saved.comfort as Score, warmth: saved.warmth, note: saved.note }
    : { note: '' });
  const [isChanged, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const complete: RatingInput | null = draft.look && draft.feel && draft.comfort && draft.warmth
    ? { look: draft.look, feel: draft.feel, comfort: draft.comfort, warmth: draft.warmth, note: draft.note }
    : null;

  const edit = (change: Partial<Draft>) => {
    setDraft((now) => ({ ...now, ...change }));
    setChanged(true);
  };

  const run = async (work: () => Promise<void>, failure: string) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
      onDone(true);
    } catch {
      setProblem(failure);
      setBusy(false);
    }
  };

  return (
    <Sheet title={`Rate ${longDate(day.date)}`} isChanged={isChanged && !busy} onClose={() => onDone(false)}>
      <form className="oev-form" onSubmit={(event) => {
        event.preventDefault();
        if (complete) void run(() => saveRating(day.wearId, complete), 'Your rating was not saved. Try again.');
      }}>
        {SCALES.map(({ key, label, words }) => (
          <fieldset key={key} className="rate-scale" disabled={busy}>
            <legend className="label">{label}{draft[key] && <span className="muted"> · {words[draft[key]!]}</span>}</legend>
            <div className="rate-scores">
              {SCORES.map((score) => (
                <button key={score} type="button" className={draft[key] === score ? 'rate-score on' : 'rate-score'}
                  aria-pressed={draft[key] === score} aria-label={`${label} ${score} of 5, ${words[score]}`} title={words[score]}
                  onClick={() => edit({ [key]: score })}>{score}</button>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset className="rate-scale" disabled={busy}>
          <legend className="label">Warmth</legend>
          <div className="chips">
            {WARMTH.map((option) => (
              <Chip key={option.value} label={option.label} selected={draft.warmth === option.value} disabled={busy}
                onPress={() => edit({ warmth: option.value })} />
            ))}
          </div>
        </fieldset>
        <TextArea label="Note (optional)" value={draft.note} maxLength={NOTE_MAX} disabled={busy} rows={2} onChangeText={(note) => edit({ note })} />
        {problem && <Problem text={problem} />}
        <Button type="submit" label="Save rating" loading={busy} disabled={!complete} />
        {saved && (
          <Confirm label="Remove rating" title="Remove this rating?" message="The outfit stays in your history. Its note goes too." yes="Remove rating" disabled={busy}
            onConfirm={() => void run(() => deleteRating(day.wearId), 'Your rating was not removed. Try again.')} />
        )}
      </form>
    </Sheet>
  );
}
