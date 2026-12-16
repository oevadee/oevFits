import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export type CutoutImageProps = {
  uri: string;
  /** Side of the square in points. Without it, the image fills the width of its parent. */
  size?: number;
  style?: StyleProp<ViewStyle>;
  /** Leave out when text beside it already names the garment. */
  accessibilityLabel?: string;
};

/**
 * A garment without background. Two layers keep black clothes visible on the dark theme:
 * a radial gradient behind the garment, and a glow along its outline. The glow is an iOS layer
 * shadow, which follows the image's transparency only while its view has no background colour.
 * (`filter: drop-shadow` needs a React Native flag that is off by default.)
 */
export function CutoutImage({ uri, size, style, accessibilityLabel }: CutoutImageProps) {
  const { colors, scheme } = useTheme();
  const halo = colors.cutoutHalo;
  // Same colour at zero alpha: fading to `transparent` would pass through grey.
  const clear = `${halo.slice(0, 7)}00`;

  return (
    <View
      style={[
        size === undefined ? styles.fluid : { width: size, height: size },
        {
          backgroundImage: `radial-gradient(circle closest-side at center, ${halo} 0%, ${halo} 45%, ${clear} 100%)`,
        },
        style,
      ]}
    >
      <View
        style={[
          styles.glow,
          {
            shadowColor: halo,
            shadowOffset: { width: 0, height: scheme === 'dark' ? 0 : 4 },
          },
        ]}
      >
        <Image
          source={{ uri }}
          contentFit="contain"
          recyclingKey={uri}
          transition={150}
          accessible={accessibilityLabel !== undefined}
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
          style={styles.image}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fluid: { width: '100%', aspectRatio: 1 },
  // The margin leaves room for the halo around the garment.
  glow: { flex: 1, margin: '6%', shadowOpacity: 1, shadowRadius: 12 },
  image: { flex: 1 },
});
