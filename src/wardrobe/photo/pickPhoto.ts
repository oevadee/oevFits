import * as ImagePicker from 'expo-image-picker';

/** Lets the user choose a photo from the library. Resolves to null when they cancel. */
export async function pickPhoto(): Promise<{ uri: string } | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    // Hands over the original file instead of a transcoded copy.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { uri: asset.uri } : null;
}
