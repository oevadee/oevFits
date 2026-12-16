import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

/** Stands in for the native camera: one button for each thing the real one reports. */
export function MockCamera(props: {
  category: string;
  onPhoto: (photo: { uri: string }) => void;
  onClose: () => void;
  onPickLibrary: () => void;
}) {
  const button = (label: string, onPress: () => void): ReactNode => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} />
  );
  return (
    <View>
      <Text>{`camera for ${props.category}`}</Text>
      {button('Shutter', () => props.onPhoto({ uri: 'file:///photo.jpg' }))}
      {button('Close camera', props.onClose)}
      {button('Library', props.onPickLibrary)}
    </View>
  );
}
