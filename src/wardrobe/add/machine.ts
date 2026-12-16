import type { AnalyzeResult } from 'garment-cutout';

import { hasEdits, withoutEdit, type Edits } from '../form/details';
import type { Category, GarmentColor, NewGarment } from '../types';

export type Source = 'camera' | 'library';
export type Photo = { uri: string; source: Source };
export type Notice = 'saved' | 'picker-failed';

/** Everything the photo gives: files ready to store, and the colours found in them. */
export type Cutout = { files: NewGarment['photo']; colors: GarmentColor[] };

/** Which objects belong to the garment, and whether that is clear enough not to ask. */
export type Choice = { selected: number[]; certain: boolean };

type Selection = { category: Category; photo: Photo; analysis: AnalyzeResult; selected: number[] };
type Reviewed = Selection & { cutout: Cutout };

/**
 * `run` names the async job a state is waiting for. Results carry the run they were started
 * with, so anything that arrives after a cancel or retake no longer matches and is dropped.
 * `edits` live outside the steps, so taking the photo again does not lose them.
 */
export type FlowState = { run: number; edits: Edits } & (
  | { step: 'category' }
  /** `back` is the garment a retake started from. Closing the camera returns to it. */
  | { step: 'camera'; category: Category; picking: boolean; notice: Notice | null; back: Reviewed | null }
  | { step: 'analyzing'; category: Category; photo: Photo }
  | { step: 'analyzeFailed'; category: Category; photo: Photo; message: string }
  | { step: 'empty'; category: Category; photo: Photo; analysis: AnalyzeResult }
  | ({ step: 'select' } & Selection)
  | ({ step: 'preparing' } & Selection)
  | ({ step: 'prepareFailed'; message: string } & Selection)
  | ({ step: 'review'; saveError: string | null } & Reviewed)
  | ({ step: 'saving'; another: boolean } & Reviewed)
  | { step: 'done'; cutout: Cutout }
);

export type FlowEvent =
  | { type: 'categoryChosen'; category: Category }
  | { type: 'photoTaken'; uri: string }
  | { type: 'pickStarted' }
  | { type: 'pickEnded'; run: number; uri: string | null; failed: boolean }
  | { type: 'cameraClosed' }
  | { type: 'analyzed'; run: number; analysis: AnalyzeResult; choice: Choice }
  | { type: 'prepared'; run: number; cutout: Cutout }
  | { type: 'saved'; run: number }
  | { type: 'failed'; run: number; message: string }
  | { type: 'toggled'; run: number; id: number }
  | { type: 'confirmed' }
  | { type: 'reselect' }
  | { type: 'edited'; change: Edits }
  | { type: 'colorsReset' }
  | { type: 'save'; another: boolean }
  | { type: 'retry' }
  | { type: 'retake' }
  | { type: 'reset' };

/** Starts at the camera when the category is already known. */
export function start(category: Category | null, run = 0, notice: Notice | null = null): FlowState {
  return category === null
    ? { step: 'category', run, edits: {} }
    : { step: 'camera', run, edits: {}, category, picking: false, notice, back: null };
}

export function reduce(state: FlowState, event: FlowEvent): FlowState {
  if ('run' in event && event.run !== state.run) return state;
  const next = { run: state.run + 1, edits: state.edits };

  switch (event.type) {
    case 'reset':
      return start(null, next.run);

    case 'categoryChosen':
      if (state.step !== 'category') return state;
      return { ...next, step: 'camera', category: event.category, picking: false, notice: null, back: null };

    case 'photoTaken':
      if (state.step !== 'camera' || state.picking) return state;
      return {
        ...next, step: 'analyzing', category: state.category, photo: { uri: event.uri, source: 'camera' },
      };

    case 'pickStarted':
      if (state.step !== 'camera' || state.picking) return state;
      return { ...state, run: next.run, picking: true, notice: null };

    case 'pickEnded':
      if (state.step !== 'camera') return state;
      if (event.uri === null) {
        return { ...state, picking: false, notice: event.failed ? 'picker-failed' : null };
      }
      return {
        ...next, step: 'analyzing', category: state.category, photo: { uri: event.uri, source: 'library' },
      };

    case 'cameraClosed':
      if (state.step !== 'camera') return state;
      return state.back
        ? { ...next, ...state.back, step: 'review', saveError: null }
        : { ...next, step: 'category' };

    case 'analyzed': {
      if (state.step !== 'analyzing') return state;
      const { category, photo } = state;
      const { analysis, choice } = event;
      if (analysis.instances.length === 0) return { ...next, step: 'empty', category, photo, analysis };
      const ready = choice.certain && choice.selected.length > 0;
      return {
        ...next, step: ready ? 'preparing' : 'select', category, photo, analysis, selected: choice.selected,
      };
    }

    case 'toggled': {
      if (state.step !== 'select') return state;
      const ids = state.analysis.instances.map((instance) => instance.id);
      if (!ids.includes(event.id)) return state;
      return { ...state, selected: ids.filter((id) => state.selected.includes(id) !== (id === event.id)) };
    }

    case 'confirmed':
      if (state.step !== 'select' || state.selected.length === 0) return state;
      return { ...next, ...selectionOf(state), step: 'preparing' };

    case 'reselect':
      if (state.step !== 'review' && state.step !== 'prepareFailed') return state;
      if (state.analysis.instances.length < 2) return state;
      return { ...next, ...selectionOf(state), step: 'select' };

    case 'prepared':
      if (state.step !== 'preparing') return state;
      return { ...next, ...selectionOf(state), step: 'review', cutout: event.cutout, saveError: null };

    case 'edited': {
      if (state.step !== 'review') return state;
      const { category = state.category, ...change } = event.change;
      return { ...state, category, edits: { ...state.edits, ...change } };
    }

    case 'colorsReset':
      if (state.step !== 'review') return state;
      return { ...state, edits: withoutEdit(state.edits, 'colors') };

    case 'save':
      if (state.step !== 'review') return state;
      return { ...next, ...reviewedOf(state), step: 'saving', another: event.another };

    case 'saved':
      if (state.step !== 'saving') return state;
      return state.another
        ? start(state.category, next.run, 'saved')
        : { step: 'done', run: next.run, edits: {}, cutout: state.cutout };

    case 'failed':
      switch (state.step) {
        case 'analyzing':
          return { ...state, ...next, step: 'analyzeFailed', message: event.message };
        case 'preparing':
          return { ...state, ...next, step: 'prepareFailed', message: event.message };
        case 'saving':
          return { ...next, ...reviewedOf(state), step: 'review', saveError: event.message };
        default:
          return state;
      }

    case 'retry':
      if (state.step === 'analyzeFailed') {
        return { ...next, step: 'analyzing', category: state.category, photo: state.photo };
      }
      if (state.step === 'prepareFailed') return { ...next, ...selectionOf(state), step: 'preparing' };
      return state;

    case 'retake':
      if (!('photo' in state) || state.step === 'saving') return state;
      return {
        ...next, step: 'camera', category: state.category, picking: false, notice: null,
        back: state.step === 'review' ? reviewedOf(state) : null,
      };
  }
}

function selectionOf({ category, photo, analysis, selected }: Selection): Selection {
  return { category, photo, analysis, selected };
}

function reviewedOf(state: Reviewed): Reviewed {
  return { ...selectionOf(state), cutout: state.cutout };
}

/** True when leaving would lose something the user would have to redo. */
export function hasUnsavedWork(state: FlowState): boolean {
  if (state.step === 'done') return false;
  if (state.step === 'review' || state.step === 'saving') return true;
  if (state.step === 'camera' && state.back) return true;
  return hasEdits(state.edits);
}

/** The native session a state still needs, if any. */
export function sessionOf(state: FlowState): string | null {
  if (state.step === 'camera') return state.back?.analysis.sessionId ?? null;
  return 'analysis' in state ? state.analysis.sessionId : null;
}
