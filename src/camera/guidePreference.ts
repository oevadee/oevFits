import Storage from 'expo-sqlite/kv-store';

const KEY = 'camera.guide';

/** On unless it was switched off. */
export function readGuideOn(): boolean {
  try {
    return Storage.getItemSync(KEY) !== 'off';
  } catch (error) {
    console.warn('Could not read the camera guide setting', error);
    return true;
  }
}

export function writeGuideOn(on: boolean): void {
  try {
    Storage.setItemSync(KEY, on ? 'on' : 'off');
  } catch (error) {
    console.warn('Could not save the camera guide setting', error);
  }
}
