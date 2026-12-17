import { Directory, Paths } from 'expo-file-system';

/** Folders where a capture leaves photos, masks and drafts that saving does not clean up. */
const CAPTURE_CACHES = ['GarmentCutout', 'ImagePicker', 'ImageManipulator', 'Camera'];

/** Empties the capture folders. Call at startup only, when no capture can be using them. */
export function clearCaptureCache(): void {
  for (const name of CAPTURE_CACHES) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch (error) {
      console.warn(`Could not clear the ${name} cache`, error);
    }
  }
}
