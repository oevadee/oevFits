import { isCutoutSupported } from 'garment-cutout';
import * as ImagePicker from 'expo-image-picker';

import type { PickResult } from './controller';
import type { Source } from './machine';

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: false,
  quality: 1,
  // Hands over the original file instead of a transcoded copy.
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
};

export async function pickPhoto(source: Source): Promise<PickResult> {
  if (source === 'library') return firstAsset(await ImagePicker.launchImageLibraryAsync(OPTIONS));

  // Opening the camera on the simulator crashes the app natively, so it must not be tried.
  // Cutouts are unsupported there too, which is the only signal available without another package.
  if (!isCutoutSupported()) return { problem: 'camera-unavailable' };

  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { problem: 'permission-denied' };
  return firstAsset(await ImagePicker.launchCameraAsync(OPTIONS));
}

function firstAsset(result: ImagePicker.ImagePickerResult): PickResult {
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { uri: asset.uri } : null;
}
