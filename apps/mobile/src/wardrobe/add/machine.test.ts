import { analysis } from '../photo/testFixtures';
import { hasUnsavedWork, reduce, sessionsOf, start, type Cutout, type FlowEvent, type FlowState } from './machine';

const cutout: Cutout = {
  base: { cutoutUri: 'b', thumbnailUri: 't', originalUri: 'o', width: 9, height: 12 },
  look: 'studio',
  files: { cutoutUri: 'c', thumbnailUri: 't', originalUri: 'o', format: 'webp', width: 9, height: 12 },
  colors: [{ hex: '#111111', share: 1 }],
};

/** Adds the current run to async results, as the controller does. */
type Step = FlowEvent extends infer E ? (E extends { run: number } ? Omit<E, 'run'> : E) : never;
const play = (state: FlowState, ...events: Step[]) =>
  events.reduce((current, event) => reduce(current, { run: current.run, ...event } as FlowEvent), state);

const analyzed = (ids: number[], certain = true): Step => ({
  type: 'analyzed', analysis: analysis(ids), choice: { selected: ids, certain },
});
const taken: Step = { type: 'photoTaken', uri: 'p' };
const prepared: Step = { type: 'prepared', cutout };
const review = () => play(start('tshirt'), taken, analyzed([1, 2]), prepared);

it('skips the grid only when the category is known', () => {
  expect(start('jacket')).toMatchObject({ step: 'camera', category: 'jacket' });
  expect(play(start(null), { type: 'categoryChosen', category: 'hat' })).toMatchObject({ step: 'camera', category: 'hat' });
});

it('skips object selection when the choice is certain, and offers it later', () => {
  const state = review();
  expect(state).toMatchObject({ step: 'review', selected: [1, 2] });
  expect(play(state, { type: 'reselect' })).toMatchObject({ step: 'select' });
});

it('asks when the choice is uncertain, and needs at least one object', () => {
  const state = play(start('tshirt'), taken, analyzed([1, 2], false));
  expect(state.step).toBe('select');
  const none = play(state, { type: 'toggled', id: 1 }, { type: 'toggled', id: 2 });
  expect(play(none, { type: 'confirmed' })).toBe(none);
  expect(play(none, { type: 'toggled', id: 2 }, { type: 'confirmed' })).toMatchObject({ step: 'preparing', selected: [2] });
});

it('drops results of an earlier run', () => {
  const first = play(start('tshirt'), taken);
  const second = play(first, { type: 'retake' }, taken);
  expect(reduce(second, { type: 'analyzed', run: first.run, analysis: analysis([1]), choice: { selected: [1], certain: true } })).toBe(second);
});

it('ignores a second shutter press and a photo during library picking', () => {
  const state = play(start('tshirt'), taken);
  expect(play(state, taken)).toBe(state);
  const picking = play(start('tshirt'), { type: 'pickStarted' });
  expect(play(picking, taken)).toBe(picking);
  expect(play(picking, { type: 'pickEnded', uri: 'l', failed: false })).toMatchObject({ step: 'analyzing', photo: { source: 'library' } });
});

it('returns to the old cutout when a retake is cancelled, and keeps its session', () => {
  const camera = play(review(), { type: 'edited', change: { warmth: 5 } }, { type: 'retake' });
  expect(sessionsOf(camera)).toEqual(['s1']);
  expect(hasUnsavedWork(camera)).toBe(true);
  expect(play(camera, { type: 'cameraClosed' })).toMatchObject({ step: 'review', cutout, edits: { warmth: 5 } });
  const next = play(camera, taken);
  expect(sessionsOf(next)).toEqual(['s1']);
  expect(next.edits).toEqual({ warmth: 5 });
});

describe('after a retake', () => {
  const secondPhoto: Step = { type: 'analyzed', analysis: analysis([1, 2], 's2'), choice: { selected: [1], certain: false } };
  const nothing: Step = { type: 'analyzed', analysis: analysis([], 's2'), choice: { selected: [], certain: true } };
  const failed: Step = { type: 'failed', message: 'm' };
  const retaken = () => play(review(), { type: 'retake' }, taken);

  it.each<[string, Step[], string[]]>([
    ['analyzing', [], ['s1']],
    ['analyzeFailed', [failed], ['s1']],
    ['empty', [nothing], ['s1', 's2']],
    ['select', [secondPhoto], ['s1', 's2']],
    ['preparing', [secondPhoto, { type: 'confirmed' }], ['s1', 's2']],
    ['prepareFailed', [secondPhoto, { type: 'confirmed' }, failed], ['s1', 's2']],
  ])('keeps the finished cutout while %s', (step, events, sessions) => {
    const state = play(retaken(), ...events);
    expect(state.step).toBe(step);
    expect(sessionsOf(state)).toEqual(sessions);
    expect(hasUnsavedWork(state)).toBe(true);
    expect(play(state, { type: 'previousKept' })).toMatchObject({ step: 'review', cutout, analysis: { sessionId: 's1' } });
    expect(play(state, { type: 'retake' }, { type: 'cameraClosed' })).toMatchObject({ step: 'review', cutout });
  });

  it('keeps it through retries and a new choice of objects', () => {
    const state = play(
      retaken(), failed, { type: 'retry' }, secondPhoto, { type: 'confirmed' }, failed, { type: 'reselect' },
      { type: 'confirmed' }, failed, { type: 'retry' },
    );
    expect(state).toMatchObject({ step: 'preparing', back: { cutout } });
  });

  it('lets it go once the new cutout is ready', () => {
    const state = play(retaken(), secondPhoto, { type: 'confirmed' }, prepared);
    expect(sessionsOf(state)).toEqual(['s2']);
    expect(play(state, { type: 'previousKept' })).toBe(state);
  });
});

it('returns to the old cutout when choosing other objects is given up', () => {
  const state = play(review(), { type: 'reselect' }, { type: 'toggled', id: 2 });
  expect(sessionsOf(state)).toEqual(['s1']);
  expect(play(state, { type: 'previousKept' })).toMatchObject({ step: 'review', selected: [1, 2], cutout });
});

it('saves once, and starts the next garment clean in the same category', () => {
  const state = play(review(), { type: 'edited', change: { category: 'jacket', name: 'x' } }, { type: 'save', another: true });
  expect(play(state, { type: 'save', another: true })).toBe(state);
  expect(play(state, { type: 'saved' })).toMatchObject({ step: 'camera', category: 'jacket', edits: {}, notice: 'saved', back: null });
});

it('keeps everything when saving fails', () => {
  const state = play(review(), { type: 'edited', change: { name: 'x' } }, { type: 'save', another: false }, { type: 'failed', message: 'full' });
  expect(state).toMatchObject({ step: 'review', saveError: 'full', edits: { name: 'x' }, cutout });
});

it('puts detected colours back', () => {
  const state = play(review(), { type: 'edited', change: { colors: [], warmth: 2 } }, { type: 'colorsReset' });
  expect(state.edits).toEqual({ warmth: 2 });
});

it('retries what failed', () => {
  expect(play(start('hat'), taken, { type: 'failed', message: 'm' }, { type: 'retry' }).step).toBe('analyzing');
  expect(play(start('hat'), taken, analyzed([1]), { type: 'failed', message: 'm' }, { type: 'retry' }).step).toBe('preparing');
});

it('asks before leaving only when something would be lost', () => {
  expect(hasUnsavedWork(start('tshirt'))).toBe(false);
  expect(hasUnsavedWork(play(start('tshirt'), taken))).toBe(false);
  expect(hasUnsavedWork(review())).toBe(true);
  const retaken = play(review(), { type: 'edited', change: { name: 'x' } }, { type: 'retake' }, taken);
  expect(hasUnsavedWork(retaken)).toBe(true);
  expect(hasUnsavedWork(play(review(), { type: 'save', another: false }, { type: 'saved' }))).toBe(false);
});

it('keeps the old look on screen while another is made, and drops the one no longer wanted', () => {
  const waiting = play(review(), { type: 'lookChosen', look: 'original' });
  expect(waiting).toMatchObject({ step: 'review', pending: 'original', cutout: { look: 'studio' } });
  expect(play(waiting, { type: 'save', another: false })).toBe(waiting);

  const back = play(waiting, { type: 'lookChosen', look: 'studio' });
  expect(back).toMatchObject({ pending: null, cutout: { look: 'studio' } });
  const late = { type: 'prepared', run: waiting.run, cutout: { ...cutout, look: 'original' } } as const;
  expect(reduce(back, late)).toBe(back);
  expect(reduce(waiting, late)).toMatchObject({ pending: null, cutout: { look: 'original' } });
  expect(play(waiting, { type: 'failed', message: 'no' })).toMatchObject({ step: 'review', pending: null, saveError: 'no' });
});
