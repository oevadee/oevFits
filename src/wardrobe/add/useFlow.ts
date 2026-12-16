import { analyze, extractColors, instanceAt, release, render } from 'garment-cutout';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { pickPhoto } from '@/lab/capture/pickPhoto';
import { toWebp } from '@/lab/convert';

import type { Category, NewGarment } from '../types';
import { createFlow } from './controller';
import { chooseObjects } from './selection';

/** `category` and `save` are read once, when the flow starts. */
export function useFlow(category: Category | null, save: (garment: NewGarment) => Promise<unknown>) {
  const [flow] = useState(() =>
    createFlow(
      {
        pickFromLibrary: () => pickPhoto('library'),
        analyze, chooseObjects, render, instanceAt, release, toWebp, extractColors, save,
      },
      category,
    ),
  );
  const state = useSyncExternalStore(flow.subscribe, flow.getState);

  useEffect(() => () => flow.reset(), [flow]);

  return { state, flow };
}
