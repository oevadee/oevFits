import type { AnalyzeResult, RenderResult } from 'garment-cutout';

import type { Scenario, Verdict } from '@/lab/types';

export type Source = 'camera' | 'library';
export type PickProblem = 'permission-denied' | 'camera-unavailable' | 'picker-failed';

export type Photo = { uri: string; source: Source };
export type Draft = { verdict: Verdict | null; scenario: Scenario; note: string };

/** The draft travels along, so choosing other objects does not lose the verdict or note. */
type Selection = { photo: Photo; analysis: AnalyzeResult; selected: number[]; draft: Draft };
type Reviewed = Selection & { render: RenderResult };

/**
 * `run` names the async job a state is waiting for. Results carry the run they were started
 * with, so anything that arrives after a cancel or retake no longer matches and is dropped.
 */
export type CaptureState = { run: number } & (
  | { step: 'choose'; picking: boolean; problem: PickProblem | null; justSaved: boolean }
  | { step: 'analyzing'; photo: Photo }
  | { step: 'empty'; photo: Photo; analysis: AnalyzeResult }
  | ({ step: 'select' } & Selection)
  | ({ step: 'rendering' } & Selection)
  | ({ step: 'review'; saveError: string | null } & Reviewed)
  | ({ step: 'saving'; another: boolean } & Reviewed)
  | { step: 'analyzeFailed'; photo: Photo; message: string }
  | ({ step: 'renderFailed'; message: string } & Selection)
  | { step: 'done' }
);

export type CaptureEvent =
  | { type: 'pickStarted' }
  | { type: 'pickEnded'; run: number; problem: PickProblem | null }
  | { type: 'picked'; run: number; photo: Photo }
  | { type: 'analyzed'; run: number; analysis: AnalyzeResult }
  | { type: 'rendered'; run: number; render: RenderResult }
  | { type: 'failed'; run: number; message: string }
  | { type: 'saved'; run: number }
  | { type: 'toggled'; run: number; id: number }
  | { type: 'confirmed' }
  | { type: 'reselect' }
  | { type: 'edited'; change: Partial<Draft> }
  | { type: 'save'; another: boolean }
  | { type: 'retry' }
  | { type: 'reset' };

const EMPTY_DRAFT: Draft = { verdict: null, scenario: 'plain', note: '' };

export const initialState: CaptureState = choose(0);

function choose(run: number, justSaved = false): CaptureState {
  return { step: 'choose', run, picking: false, problem: null, justSaved };
}

export function reduce(state: CaptureState, event: CaptureEvent): CaptureState {
  if ('run' in event && event.run !== state.run) return state;
  const run = state.run + 1;

  switch (event.type) {
    case 'reset':
      return choose(run);

    case 'pickStarted':
      if (state.step !== 'choose' || state.picking) return state;
      return { ...choose(run), picking: true } as CaptureState;

    case 'pickEnded':
      if (state.step !== 'choose') return state;
      return { ...state, picking: false, problem: event.problem };

    case 'picked':
      if (state.step !== 'choose' || !state.picking) return state;
      return { step: 'analyzing', run, photo: event.photo };

    case 'analyzed': {
      if (state.step !== 'analyzing') return state;
      const { photo } = state;
      const { analysis } = event;
      const selected = analysis.instances.map((instance) => instance.id);
      if (selected.length === 0) return { step: 'empty', run, photo, analysis };
      return { step: selected.length === 1 ? 'rendering' : 'select', run, photo, analysis, selected, draft: EMPTY_DRAFT };
    }

    case 'toggled': {
      if (state.step !== 'select') return state;
      if (!state.analysis.instances.some((instance) => instance.id === event.id)) return state;
      const selected = state.analysis.instances
        .map((instance) => instance.id)
        .filter((id) => state.selected.includes(id) !== (id === event.id));
      return { ...state, selected };
    }

    case 'confirmed':
      if (state.step !== 'select' || state.selected.length === 0) return state;
      return { ...state, step: 'rendering', run };

    case 'reselect':
      if (state.step !== 'review' && state.step !== 'renderFailed') return state;
      if (state.analysis.instances.length < 2) return state;
      return { step: 'select', run, ...selectionOf(state) };

    case 'rendered':
      if (state.step !== 'rendering') return state;
      return {
        ...selectionOf(state),
        step: 'review',
        run,
        render: event.render,
        saveError: null,
      };

    case 'edited':
      if (state.step !== 'review') return state;
      return { ...state, draft: { ...state.draft, ...event.change } };

    case 'save':
      if (state.step !== 'review' || state.draft.verdict === null) return state;
      return {
        ...selectionOf(state),
        step: 'saving',
        run,
        render: state.render,
        another: event.another,
      };

    case 'saved':
      if (state.step !== 'saving') return state;
      return state.another ? choose(run, true) : { step: 'done', run };

    case 'failed':
      switch (state.step) {
        case 'analyzing':
          return { step: 'analyzeFailed', run, photo: state.photo, message: event.message };
        case 'rendering':
          return { ...selectionOf(state), step: 'renderFailed', run, message: event.message };
        case 'saving':
          return {
            ...selectionOf(state),
            step: 'review',
            run,
            render: state.render,
            saveError: event.message,
          };
        default:
          return state;
      }

    case 'retry':
      if (state.step === 'analyzeFailed') return { step: 'analyzing', run, photo: state.photo };
      if (state.step === 'renderFailed') return { ...selectionOf(state), step: 'rendering', run };
      return state;
  }
}

function selectionOf({ photo, analysis, selected, draft }: Selection): Selection {
  return { photo, analysis, selected, draft };
}

/** True when leaving would lose something the user would have to redo. */
export function hasUnsavedWork(state: CaptureState): boolean {
  if (state.step === 'review' || state.step === 'saving') return true;
  return 'draft' in state && (state.draft.verdict !== null || state.draft.note.trim() !== '');
}

/** The native session a state still needs, if any. */
export function sessionOf(state: CaptureState): string | null {
  return 'analysis' in state ? state.analysis.sessionId : null;
}
