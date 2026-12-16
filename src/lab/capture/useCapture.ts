import { analyze, instanceAt, release, render } from 'garment-cutout';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { toWebp } from '@/lab/convert';
import { addLabItem } from '@/lab/storage';

import { createCaptureController } from './controller';
import { pickPhoto } from './pickPhoto';

export function useCapture() {
  const [capture] = useState(() =>
    createCaptureController({ pick: pickPhoto, analyze, render, instanceAt, release, toWebp, addLabItem }),
  );
  const state = useSyncExternalStore(capture.subscribe, capture.getState);

  useEffect(() => () => capture.reset(), [capture]);

  return { state, capture };
}
