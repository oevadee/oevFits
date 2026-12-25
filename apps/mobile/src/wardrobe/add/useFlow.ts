import type { Category, NewGarment } from '@oevfits/core/wardrobe/types';
import { analyze, extractColors, instanceAt, release, relight, render } from 'garment-cutout';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { toWebp } from '../photo/convert';
import { pickPhoto } from '../photo/pickPhoto';
import { createFlow } from './controller';
import { chooseObjects } from './selection';

/** `category` and `save` are read once, when the flow starts. */
export function useFlow(category: Category | null, save: (garment: NewGarment) => Promise<unknown>) {
  const [flow] = useState(() =>
    createFlow(
      {
        pickFromLibrary: pickPhoto,
        analyze, chooseObjects, render, relight, instanceAt, release, toWebp, extractColors, save,
      },
      category,
    ),
  );
  const state = useSyncExternalStore(flow.subscribe, flow.getState);

  useEffect(() => () => flow.reset(), [flow]);

  return { state, flow };
}
