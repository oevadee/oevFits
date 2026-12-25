import { hasEdits, withoutEdit, type Edits } from '@oevfits/core/wardrobe/form/details';
import type { Look } from '@oevfits/core/wardrobe/photo/looks';
import type { Category, GarmentColor, NewGarment } from '@oevfits/core/wardrobe/types';
import type { AnalyzeResult } from 'garment-cutout';


export type Source = 'camera' | 'library';
export type Photo = { uri: string; source: Source };
export type Notice = 'saved' | 'picker-failed';

/** The cutout as it was photographed, which every look starts from. */
export type Base = { cutoutUri: string; thumbnailUri: string; originalUri: string; width: number; height: number };
/** Everything the photo gives: files ready to store, and the colours found in them. */
export type Cutout = { base: Base; look: Look; files: NewGarment['photo']; colors: GarmentColor[] };

/** Which objects belong to the garment, and whether that is clear enough not to ask. */
export type Choice = { selected: number[]; certain: boolean };

type Selection = { category: Category; photo: Photo; analysis: AnalyzeResult; selected: number[] };
type Reviewed = Selection & { cutout: Cutout };
type Back = { back: Reviewed | null };

/**
 * `run` names the async job a state is waiting for. Results carry the run they were started
 * with, so anything that arrives after a cancel or retake no longer matches and is dropped.
 * `edits` live outside the steps, so taking the photo again does not lose them.
 * `back` is the finished cutout a retake or another choice of objects started from. It stays
 * until a new cutout is ready, so the user can always return to it.
 */
export type FlowState = { run: number; edits: Edits } & (
  | { step: 'category' }
  | ({ step: 'camera'; category: Category; picking: boolean; notice: Notice | null } & Back)
  | ({ step: 'analyzing'; category: Category; photo: Photo } & Back)
  | ({ step: 'analyzeFailed'; category: Category; photo: Photo; message: string } & Back)
  | ({ step: 'empty'; category: Category; photo: Photo; analysis: AnalyzeResult } & Back)
  | ({ step: 'select' } & Selection & Back)
  | ({ step: 'preparing' } & Selection & Back)
  | ({ step: 'prepareFailed'; message: string } & Selection & Back)
  /** `pending` is the look being made. The one on screen stays until it is ready. */
  | ({ step: 'review'; saveError: string | null; pending: Look | null } & Reviewed)
  | ({ step: 'saving'; another: boolean } & Reviewed)
  | { step: 'done'; cutout: Cutout }
);

export type FlowEvent =
  | { type: 'categoryChosen'; category: Category }
  | { type: 'photoTaken'; uri: string }
  | { type: 'pickStarted' }
  | { type: 'pickEnded'; run: number; uri: string | null; failed: boolean }
  | { type: 'cameraClosed' }
  | { type: 'previousKept' }
  | { type: 'analyzed'; run: number; analysis: AnalyzeResult; choice: Choice }
  | { type: 'prepared'; run: number; cutout: Cutout }
  | { type: 'lookChosen'; look: Look }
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
        back: state.back,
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
        back: state.back,
      };

    case 'cameraClosed':
      if (state.step !== 'camera') return state;
      return state.back ? reviewAgain(next, state.back) : { ...next, step: 'category' };

    case 'previousKept':
      return 'back' in state && state.back ? reviewAgain(next, state.back) : state;

    case 'analyzed': {
      if (state.step !== 'analyzing') return state;
      const { category, photo, back } = state;
      const { analysis, choice } = event;
      if (analysis.instances.length === 0) return { ...next, step: 'empty', category, photo, analysis, back };
      const ready = choice.certain && choice.selected.length > 0;
      return {
        ...next, step: ready ? 'preparing' : 'select', category, photo, analysis, selected: choice.selected,
        back,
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
      return { ...next, ...selectionOf(state), step: 'preparing', back: state.back };

    case 'reselect':
      if (state.step !== 'review' && state.step !== 'prepareFailed') return state;
      if (state.analysis.instances.length < 2) return state;
      return { ...next, ...selectionOf(state), step: 'select', back: backOf(state) };

    case 'prepared':
      if (state.step === 'review' && state.pending) return { ...state, cutout: event.cutout, pending: null };
      if (state.step !== 'preparing') return state;
      return { ...next, ...selectionOf(state), step: 'review', cutout: event.cutout, saveError: null, pending: null };

    case 'lookChosen':
      if (state.step !== 'review' || event.look === (state.pending ?? state.cutout.look)) return state;
      return {
        ...state, run: next.run, saveError: null,
        // Back to the look on screen: nothing to make, and the new run drops the one on its way.
        pending: event.look === state.cutout.look ? null : event.look,
      };

    case 'edited': {
      if (state.step !== 'review') return state;
      const { category = state.category, ...change } = event.change;
      return { ...state, category, edits: { ...state.edits, ...change } };
    }

    case 'colorsReset':
      if (state.step !== 'review') return state;
      return { ...state, edits: withoutEdit(state.edits, 'colors') };

    case 'save':
      if (state.step !== 'review' || state.pending) return state;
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
          return { ...next, ...reviewedOf(state), step: 'review', saveError: event.message, pending: null };
        case 'review':
          return { ...state, saveError: event.message, pending: null };
        default:
          return state;
      }

    case 'retry':
      if (state.step === 'analyzeFailed') {
        return { ...next, step: 'analyzing', category: state.category, photo: state.photo, back: state.back };
      }
      if (state.step === 'prepareFailed') {
        return { ...next, ...selectionOf(state), step: 'preparing', back: state.back };
      }
      return state;

    case 'retake':
      if (!('photo' in state) || state.step === 'saving') return state;
      return {
        ...next, step: 'camera', category: state.category, picking: false, notice: null,
        back: backOf(state),
      };
  }
}

function selectionOf({ category, photo, analysis, selected }: Selection): Selection {
  return { category, photo, analysis, selected };
}

function reviewedOf(state: Reviewed): Reviewed {
  return { ...selectionOf(state), cutout: state.cutout };
}

/** The finished cutout to return to: the one on screen, or else the one before it. */
function backOf(state: FlowState): Reviewed | null {
  if (state.step === 'review') return reviewedOf(state);
  return 'back' in state ? state.back : null;
}

function reviewAgain(next: { run: number; edits: Edits }, back: Reviewed): FlowState {
  return { ...next, ...back, step: 'review', saveError: null, pending: null };
}

/** True when leaving would lose something the user would have to redo. */
export function hasUnsavedWork(state: FlowState): boolean {
  if (state.step === 'done') return false;
  if (state.step === 'review' || state.step === 'saving') return true;
  if ('back' in state && state.back) return true;
  return hasEdits(state.edits);
}

/**
 * The native sessions a state still needs. At most two, which is as many as the native module
 * keeps: the photo being worked on, and the one to return to.
 */
export function sessionsOf(state: FlowState): string[] {
  const sessions = new Set<string>();
  if ('back' in state && state.back) sessions.add(state.back.analysis.sessionId);
  if ('analysis' in state) sessions.add(state.analysis.sessionId);
  return [...sessions];
}
