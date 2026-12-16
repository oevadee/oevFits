import { hasUnsavedWork, initialState, reduce, sessionOf, type CaptureEvent, type CaptureState } from '../machine';
import { analysis, rendered } from '../testFixtures';

/** Fills in the current run, as the controller does for results that arrive in time. */
type Step = CaptureEvent | ((run: number) => CaptureEvent);
const play = (steps: Step[], from: CaptureState = initialState) =>
  steps.reduce<CaptureState>(
    (state, step) => reduce(state, typeof step === 'function' ? step(state.run) : step),
    from,
  );

const photo = { uri: 'file:///photo.jpg', source: 'camera' } as const;
const picked: Step[] = [{ type: 'pickStarted' }, (run) => ({ type: 'picked', run, photo })];
const analyzed = (...ids: number[]): Step[] => [
  ...picked,
  (run) => ({ type: 'analyzed', run, analysis: analysis(ids) }),
];
const reviewed = (...ids: number[]): Step[] => [
  ...analyzed(...ids),
  { type: 'confirmed' },
  (run) => ({ type: 'rendered', run, render: rendered }),
];
const keep: Step = { type: 'edited', change: { verdict: 'keep' } };

describe('choosing a photo', () => {
  it('ignores a second tap while the picker is open', () => {
    const open = play([{ type: 'pickStarted' }]);
    expect(reduce(open, { type: 'pickStarted' })).toBe(open);
  });

  it('returns to the choice without a problem when cancelled', () => {
    const state = play([{ type: 'pickStarted' }, (run) => ({ type: 'pickEnded', run, problem: null })]);
    expect(state).toMatchObject({ step: 'choose', picking: false, problem: null });
  });

  it('shows a problem until the next try', () => {
    const denied = play([
      { type: 'pickStarted' },
      (run) => ({ type: 'pickEnded', run, problem: 'permission-denied' }),
    ]);
    expect(denied).toMatchObject({ problem: 'permission-denied' });
    expect(play([{ type: 'pickStarted' }], denied)).toMatchObject({ problem: null });
  });
});

describe('after analysis', () => {
  it('offers another photo when nothing was found', () => {
    expect(play(analyzed()).step).toBe('empty');
  });

  it('skips selection for a single object', () => {
    expect(play(analyzed(3))).toMatchObject({ step: 'rendering', selected: [3] });
  });

  it('selects every object by default', () => {
    expect(play(analyzed(1, 2, 3))).toMatchObject({ step: 'select', selected: [1, 2, 3] });
  });

  it('toggles objects, keeps their order and ignores unknown ids', () => {
    const toggle = (id: number): Step => (run) => ({ type: 'toggled', run, id });
    expect(play([...analyzed(1, 2, 3), toggle(1), toggle(9)])).toMatchObject({ selected: [2, 3] });
    expect(play([...analyzed(1, 2, 3), toggle(1), toggle(1)])).toMatchObject({ selected: [1, 2, 3] });
  });

  it('cannot continue with nothing selected', () => {
    const none = play([...analyzed(1, 2), (run) => ({ type: 'toggled', run, id: 1 }), (run) => ({ type: 'toggled', run, id: 2 })]);
    expect(reduce(none, { type: 'confirmed' })).toBe(none);
  });

  it('drops results from an earlier run', () => {
    const analyzing = play(picked);
    const cancelled = reduce(analyzing, { type: 'reset' });
    expect(reduce(cancelled, { type: 'analyzed', run: analyzing.run, analysis: analysis([1]) })).toBe(cancelled);

    const again = play(picked, cancelled);
    expect(reduce(again, { type: 'failed', run: analyzing.run, message: 'late' })).toBe(again);
  });
});

describe('review', () => {
  it('starts without a verdict and cannot be saved until one is chosen', () => {
    const state = play(reviewed(1));
    expect(state).toMatchObject({ step: 'review', draft: { verdict: null } });
    expect(reduce(state, { type: 'save', another: false })).toBe(state);
  });

  it('saves once', () => {
    const saving = play([...reviewed(1), keep, { type: 'save', another: false }]);
    expect(saving.step).toBe('saving');
    expect(reduce(saving, { type: 'save', another: false })).toBe(saving);
    expect(play([(run) => ({ type: 'saved', run })], saving).step).toBe('done');
  });

  it('starts over after save and add another', () => {
    const state = play([...reviewed(1), keep, { type: 'save', another: true }, (run) => ({ type: 'saved', run })]);
    expect(state).toMatchObject({ step: 'choose', justSaved: true });
  });

  it('keeps the draft when saving fails', () => {
    const state = play([
      ...reviewed(1),
      { type: 'edited', change: { verdict: 'fix', note: 'sleeve cut off' } },
      { type: 'save', another: false },
      (run) => ({ type: 'failed', run, message: 'disk full' }),
    ]);
    expect(state).toMatchObject({
      step: 'review',
      saveError: 'disk full',
      draft: { verdict: 'fix', note: 'sleeve cut off' },
    });
  });

  it('goes back to selection only when there was a choice', () => {
    expect(play([...reviewed(1, 2), { type: 'reselect' }])).toMatchObject({ step: 'select', selected: [1, 2] });
    expect(play([...reviewed(1), { type: 'reselect' }]).step).toBe('review');
  });

  it('keeps the verdict and note while other objects are chosen', () => {
    const draft = { verdict: 'fix', scenario: 'black', note: 'sleeve cut off' } as const;
    const reselecting: Step[] = [...reviewed(1, 2), { type: 'edited', change: draft }, { type: 'reselect' }];
    expect(hasUnsavedWork(play(reselecting))).toBe(true);
    const again: Step = (run) => ({ type: 'rendered', run, render: rendered });
    expect(play([...reselecting, { type: 'confirmed' }, again])).toMatchObject({ step: 'review', draft });
  });

  it('has nothing to lose before the first review', () => {
    expect(hasUnsavedWork(play(analyzed(1, 2)))).toBe(false);
  });
});

describe('errors', () => {
  it('retries the step that failed', () => {
    const fail: Step = (run) => ({ type: 'failed', run, message: 'no' });
    expect(play([...picked, fail]).step).toBe('analyzeFailed');
    expect(play([...picked, fail, { type: 'retry' }])).toMatchObject({ step: 'analyzing', photo });
    expect(play([...analyzed(1), fail]).step).toBe('renderFailed');
    expect(play([...analyzed(1), fail, { type: 'retry' }])).toMatchObject({ step: 'rendering', selected: [1] });
  });
});

it('holds the session from analysis until the flow ends', () => {
  expect(sessionOf(play(picked))).toBeNull();
  expect(sessionOf(play(analyzed(1, 2)))).toBe('s1');
  expect(sessionOf(play(reviewed(1)))).toBe('s1');
  expect(sessionOf(play([...reviewed(1), { type: 'reset' }]))).toBeNull();
});
