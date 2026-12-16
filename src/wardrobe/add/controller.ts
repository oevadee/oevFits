import type { AnalyzeResult, RenderOptions, RenderResult } from 'garment-cutout';

import type { PickResult } from '@/lab/capture/controller';
import type { NormalizedPoint } from '@/lab/capture/geometry';
import { messageFor } from '@/lab/capture/messages';
import { createSessions } from '@/lab/capture/sessions';
import type { ConvertResult } from '@/lab/convert';

import { newDetails, type Edits } from '../form/details';
import type { Category, GarmentColor, NewGarment } from '../types';
import {
  reduce,
  sessionsOf,
  start,
  type Choice,
  type FlowEvent,
  type FlowState,
  type Source,
} from './machine';

export type FlowDeps = {
  /** Resolves to null when the user cancels. */
  pickFromLibrary(): Promise<PickResult>;
  analyze(uri: string): Promise<AnalyzeResult>;
  chooseObjects(analysis: AnalyzeResult, source: Source, category: Category): Choice;
  render(sessionId: string, options: RenderOptions): Promise<RenderResult>;
  instanceAt(sessionId: string, x: number, y: number): Promise<number | null>;
  release(sessionId: string): unknown;
  toWebp(pngUri: string): Promise<ConvertResult>;
  extractColors(uri: string): Promise<GarmentColor[]>;
  save(garment: NewGarment): Promise<unknown>;
};

/** An error whose message is written for the user. */
export class FlowError extends Error {}

/** Colours are a bonus, so a garment never waits longer than this for them. */
const COLOR_TIMEOUT_MS = 3000;

type At<S extends FlowState['step']> = Extract<FlowState, { step: S }>;

/** Runs the side effects of the add flow. Each async result is tagged with its run. */
export function createFlow(deps: FlowDeps, category: Category | null) {
  let state = start(category);
  const listeners = new Set<() => void>();
  const sessions = createSessions(deps.release);

  function send(event: FlowEvent) {
    const previous = state;
    state = reduce(previous, event);
    if (state === previous) return;

    const needed = sessionsOf(state);
    for (const id of sessionsOf(previous)) if (!needed.includes(id)) sessions.release(id);

    if (state.run !== previous.run) {
      if (state.step === 'analyzing') void analyze(state);
      if (state.step === 'preparing') void prepare(state);
      if (state.step === 'saving') void save(state);
    }
    listeners.forEach((listener) => listener());
  }

  async function pickFromLibrary() {
    const before = state;
    send({ type: 'pickStarted' });
    if (state === before) return;
    const { run } = state;
    try {
      const result = await deps.pickFromLibrary();
      const uri = result !== null && 'uri' in result ? result.uri : null;
      send({ type: 'pickEnded', run, uri, failed: result !== null && uri === null });
    } catch {
      send({ type: 'pickEnded', run, uri: null, failed: true });
    }
  }

  async function analyze({ run, photo, category }: At<'analyzing'>) {
    try {
      const analysis = await deps.analyze(photo.uri);
      // Cancelled meanwhile: no state will ever own this session, so free it here.
      if (state.run !== run) sessions.release(analysis.sessionId);
      else {
        const choice = deps.chooseObjects(analysis, photo.source, category);
        send({ type: 'analyzed', run, analysis, choice });
      }
    } catch (error) {
      send({ type: 'failed', run, message: messageFor(error, 'This photo could not be read. Try again.') });
    }
  }

  async function prepare({ run, analysis, selected }: At<'preparing'>) {
    const { sessionId } = analysis;
    try {
      const { cutout, thumbnail } = await sessions.use(sessionId, () =>
        deps.render(sessionId, { instanceIds: selected, padding: 0 }),
      );
      if (state.run !== run) return;
      const [converted, colors] = await Promise.all([deps.toWebp(cutout.uri), findColors(cutout.uri)]);
      const files = {
        cutoutUri: converted.uri,
        thumbnailUri: thumbnail.uri,
        originalUri: analysis.imageUri,
        format: converted.format,
        width: cutout.width,
        height: cutout.height,
      };
      send({ type: 'prepared', run, cutout: { files, colors } });
    } catch (error) {
      send({ type: 'failed', run, message: messageFor(error, 'The cutout could not be created. Try again.') });
    }
  }

  /** No colours is a fine answer: they are optional, and must not keep a garment from being saved. */
  async function findColors(uri: string): Promise<GarmentColor[]> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<GarmentColor[]>((resolve) => {
      timer = setTimeout(() => resolve([]), COLOR_TIMEOUT_MS);
    });
    try {
      return await Promise.race([deps.extractColors(uri), tooLate]);
    } catch (error) {
      console.warn('Colour detection failed', error);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function save({ run, analysis, category, cutout, edits }: At<'saving'>) {
    try {
      // Storage copies files that belong to the session, so keep it alive until they are moved.
      await sessions.use(analysis.sessionId, async () => {
        await deps.save({ ...newDetails(category, cutout.colors, edits), photo: cutout.files });
      });
      send({ type: 'saved', run });
    } catch (error) {
      const message =
        error instanceof FlowError
          ? error.message
          : 'Saving failed. Nothing is lost, so try again.';
      send({ type: 'failed', run, message });
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    chooseCategory: (chosen: Category) => send({ type: 'categoryChosen', category: chosen }),
    photoTaken: (uri: string) => send({ type: 'photoTaken', uri }),
    pickFromLibrary,
    closeCamera: () => send({ type: 'cameraClosed' }),
    /** Gives up the new photo or selection and returns to the last finished cutout. */
    keepPrevious: () => send({ type: 'previousKept' }),
    toggle: (id: number) => send({ type: 'toggled', run: state.run, id }),
    async tap({ x, y }: NormalizedPoint) {
      if (state.step !== 'select') return;
      const { run } = state;
      const { sessionId } = state.analysis;
      try {
        const id = await sessions.use(sessionId, () => deps.instanceAt(sessionId, x, y));
        if (id !== null) send({ type: 'toggled', run, id });
      } catch {
        // The list below the photo still toggles every object.
      }
    },
    confirm: () => send({ type: 'confirmed' }),
    reselect: () => send({ type: 'reselect' }),
    edit: (change: Edits) => send({ type: 'edited', change }),
    resetColors: () => send({ type: 'colorsReset' }),
    save: (another: boolean) => send({ type: 'save', another }),
    retry: () => send({ type: 'retry' }),
    retake: () => send({ type: 'retake' }),
    /** Used on unmount: frees the session and orphans whatever is still running. */
    reset: () => send({ type: 'reset' }),
  };
}

export type Flow = ReturnType<typeof createFlow>;
