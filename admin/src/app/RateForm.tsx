import { Button, Chip } from 'oev-design-system/web';
import { useState } from 'react';

import type { RatingInput, Score, WarmthFelt } from '@/ratings/types';
import { SCALES, SCORES, WARMTH } from '@/ratings/ui/words';

import { deleteRating, NOTE_MAX, saveRating } from '../cloud/rate';
import { Confirm } from '../ui/Confirm';
import { Problem } from '../ui/Problem';
import type { Day } from './days';

type Draft = { look?: Score; feel?: Score; comfort?: Score; warmth?: WarmthFelt; note: string };

/** The phone's rating sheet: look, feel and comfort from 1 to 5, how warm it was, and a note. */
export function RateForm({ day, onDone }: { day: Day; onDone: (changed: boolean) => void }) {
  const saved = day.rating;
  const [draft, setDraft] = useState<Draft>(saved
    ? { look: saved.look as Score, feel: saved.feel as Score, comfort: saved.comfort as Score, warmth: saved.warmth, note: saved.note }
    : { note: '' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const complete: RatingInput | null = draft.look && draft.feel && draft.comfort && draft.warmth
    ? { look: draft.look, feel: draft.feel, comfort: draft.comfort, warmth: draft.warmth, note: draft.note }
    : null;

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
    <form className="stack-s rate-form" onSubmit={(event) => {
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
                onClick={() => setDraft({ ...draft, [key]: score })}>{score}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <fieldset className="rate-scale" disabled={busy}>
        <legend className="label">Warmth</legend>
        <div className="chips">
          {WARMTH.map((option) => (
            <Chip key={option.value} label={option.label} selected={draft.warmth === option.value} disabled={busy}
              onPress={() => setDraft({ ...draft, warmth: option.value })} />
          ))}
        </div>
      </fieldset>
      <textarea className="oev-input area" value={draft.note} maxLength={NOTE_MAX} placeholder="Note, optional" aria-label="Note, optional" disabled={busy}
        onChange={(event) => setDraft({ ...draft, note: event.target.value })} rows={2} />
      {problem && <Problem text={problem} />}
      <div className="actions-row">
        <Button small type="submit" label="Save rating" loading={busy} disabled={!complete} />
        <Button variant="quiet" small label="Cancel" disabled={busy} onPress={() => onDone(false)} />
        {saved && (
          <Confirm label="Remove rating" title="Remove this rating?" message="The outfit stays in your history. Its note goes too." yes="Remove rating" disabled={busy}
            onConfirm={() => void run(() => deleteRating(day.wearId), 'Your rating was not removed. Try again.')} />
        )}
      </div>
    </form>
  );
}
