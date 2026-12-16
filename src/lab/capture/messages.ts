import type { CutoutErrorCode } from 'garment-cutout';

import type { PickProblem } from './machine';

const CUTOUT_MESSAGES: Record<CutoutErrorCode, string> = {
  ERR_CUTOUT_UNSUPPORTED: 'This device cannot remove backgrounds.',
  ERR_CUTOUT_LOAD: 'This photo could not be opened. Try another one.',
  ERR_CUTOUT_VISION: 'Looking for the garment failed. Try again.',
  ERR_CUTOUT_SESSION: 'This photo is no longer loaded. Start again with a new photo.',
  ERR_CUTOUT_RENDER: 'The cutout could not be created. Try again.',
};

export function messageFor(error: unknown, fallback: string): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && Object.hasOwn(CUTOUT_MESSAGES, code)
    ? CUTOUT_MESSAGES[code as CutoutErrorCode]
    : fallback;
}

export const PICK_MESSAGES: Record<PickProblem, string> = {
  'permission-denied': 'oevFits is not allowed to use the camera. You can turn it on in Settings.',
  'camera-unavailable': 'There is no camera here. Choose a photo from your library instead.',
  'picker-failed': 'That did not open. Try again.',
};
