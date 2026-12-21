import { useState } from 'react';

import type { RatingInput, Score, WarmthFelt } from '@/ratings/types';
import { SCALES, SCORES, WARMTH } from '@/ratings/ui/words';

import { deleteRating, NOTE_MAX, saveRating } from '../cloud/rate';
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
            <button key={option.value} type="button" className={draft.warmth === option.value ? 'chip active' : 'chip'}
              aria-pressed={draft.warmth === option.value} onClick={() => setDraft({ ...draft, warmth: option.value })}>{option.label}</button>
          ))}
        </div>
      </fieldset>
      <textarea value={draft.note} maxLength={NOTE_MAX} placeholder="Note, optional" aria-label="Note, optional" disabled={busy}
        onChange={(event) => setDraft({ ...draft, note: event.target.value })} rows={2} />
      {problem && <p className="small error">{problem}</p>}
      <div className="actions-row">
        <button className="button small-button" type="submit" disabled={!complete || busy}>{busy ? 'Saving…' : 'Save rating'}</button>
        <button className="link small" type="button" onClick={() => onDone(false)} disabled={busy}>Cancel</button>
        {saved && (
          <button className="link small danger" type="button" disabled={busy}
            onClick={() => void run(() => deleteRating(day.wearId), 'Your rating was not removed. Try again.')}>Remove rating</button>
        )}
      </div>
    </form>
  );
}
