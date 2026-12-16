import type { AnalyzeResult, RenderOptions, RenderResult } from 'garment-cutout';

import type { ConvertResult } from '@/lab/convert';
import type { NewLabItem } from '@/lab/types';

import type { NormalizedPoint } from './geometry';
import {
  initialState,
  reduce,
  sessionOf,
  type CaptureEvent,
  type CaptureState,
  type Draft,
  type PickProblem,
  type Source,
} from './machine';
import { messageFor } from './messages';
import { createSessions } from './sessions';

export type PickResult = { uri: string } | { problem: PickProblem } | null;

export type CaptureDeps = {
  /** Resolves to null when the user cancels. */
  pick(source: Source): Promise<PickResult>;
  analyze(uri: string): Promise<AnalyzeResult>;
  render(sessionId: string, options: RenderOptions): Promise<RenderResult>;
  instanceAt(sessionId: string, x: number, y: number): Promise<number | null>;
  release(sessionId: string): unknown;
  toWebp(pngUri: string): Promise<ConvertResult>;
  addLabItem(item: NewLabItem): Promise<unknown>;
};

/** Runs the side effects of the capture machine. Each async result is tagged with its run. */
export function createCaptureController(deps: CaptureDeps) {
  let state = initialState;
  const listeners = new Set<() => void>();
  const sessions = createSessions(deps.release);

  function send(event: CaptureEvent) {
    const previous = state;
    state = reduce(previous, event);
    if (state === previous) return;

    const oldSession = sessionOf(previous);
    if (oldSession !== null && oldSession !== sessionOf(state)) sessions.release(oldSession);

    if (state.run !== previous.run) {
      if (state.step === 'analyzing') void analyze(state);
      if (state.step === 'rendering') void render(state);
      if (state.step === 'saving') void save(state);
    }
    listeners.forEach((listener) => listener());
  }

  async function pick(source: Source) {
    const before = state;
    send({ type: 'pickStarted' });
    if (state === before) return;
    const { run } = state;
    try {
      const result = await deps.pick(source);
      if (result !== null && 'uri' in result) {
        send({ type: 'picked', run, photo: { uri: result.uri, source } });
      } else {
        send({ type: 'pickEnded', run, problem: result?.problem ?? null });
      }
    } catch {
      send({ type: 'pickEnded', run, problem: 'picker-failed' });
    }
  }

  async function analyze({ run, photo }: Extract<CaptureState, { step: 'analyzing' }>) {
    try {
      const analysis = await deps.analyze(photo.uri);
      // Cancelled meanwhile: no state will ever own this session, so free it here.
      if (state.run !== run) sessions.release(analysis.sessionId);
      else send({ type: 'analyzed', run, analysis });
    } catch (error) {
      send({ type: 'failed', run, message: messageFor(error, 'This photo could not be read. Try again.') });
    }
  }

  async function render({ run, analysis, selected }: Extract<CaptureState, { step: 'rendering' }>) {
    const { sessionId } = analysis;
    try {
      const result = await sessions.use(sessionId, () =>
        deps.render(sessionId, { instanceIds: selected }),
      );
      send({ type: 'rendered', run, render: result });
    } catch (error) {
      send({ type: 'failed', run, message: messageFor(error, 'The cutout could not be created. Try again.') });
    }
  }

  async function save(saving: Extract<CaptureState, { step: 'saving' }>) {
    const { run, analysis, draft } = saving;
    const result = saving.render;
    const { verdict } = draft;
    if (verdict === null) return;
    try {
      // Storage copies files that belong to the session, so keep it alive until they are moved.
      await sessions.use(analysis.sessionId, async () => {
        const converted = await deps.toWebp(result.cutout.uri);
        await deps.addLabItem({
          scenario: draft.scenario,
          verdict,
          note: draft.note.trim(),
          format: converted.format,
          cutoutUri: converted.uri,
          thumbnailUri: result.thumbnail.uri,
          originalUri: analysis.imageUri,
          width: result.cutout.width,
          height: result.cutout.height,
          pngBytes: converted.pngBytes,
          webpBytes: converted.webpBytes,
          webpKeptAlpha: converted.webpKeptAlpha,
          instanceCount: analysis.instances.length,
          analyzeMs: analysis.durationMs,
          renderMs: result.durationMs,
        });
      });
      send({ type: 'saved', run });
    } catch {
      send({ type: 'failed', run, message: 'Saving failed. Your cutout is still here, so try again.' });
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
    pick,
    /** Drops the current photo and opens the same source again. */
    retake(source: Source) {
      send({ type: 'reset' });
      return pick(source);
    },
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
    edit: (change: Partial<Draft>) => send({ type: 'edited', change }),
    save: (another: boolean) => send({ type: 'save', another }),
    retry: () => send({ type: 'retry' }),
    /** Also used on unmount: frees the session and orphans whatever is still running. */
    reset: () => send({ type: 'reset' }),
  };
}

export type CaptureController = ReturnType<typeof createCaptureController>;
