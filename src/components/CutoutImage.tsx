import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export type CutoutImageProps = {
  uri: string;
  /** Side of the square in points. Without it, the image fills the width of its parent. */
  size?: number;
  style?: StyleProp<ViewStyle>;
  /**
   * Draws the image edge to edge in a box set by `style`, with the glow spilling outside it and
   * no gradient. FramedGarment needs this to place garments precisely.
   */
  exact?: boolean;
  /** The light along the outline. Computed per pixel, so turn it off in long lists. */
  glow?: boolean;
  /** Shown until `uri` has loaded, for example the thumbnail of the same cutout. */
  placeholderUri?: string;
  /** Fade-in in ms. */
  transition?: number;
  /** Leave out when text beside it already names the garment. */
  accessibilityLabel?: string;
};

/**
 * A garment without background. Two layers keep black clothes visible on the dark theme:
 * a radial gradient behind the garment, and a glow along its outline. The glow is an iOS layer
 * shadow, which follows the image's transparency only while its view has no background colour.
 * (`filter: drop-shadow` needs a React Native flag that is off by default.)
 */
export function CutoutImage({
  uri,
  size,
  style,
  exact = false,
  glow = true,
  placeholderUri,
  transition = 150,
  accessibilityLabel,
}: CutoutImageProps) {
  const { colors, scheme } = useTheme();
  const halo = colors.cutoutHalo;
  // Same colour at zero alpha: fading to `transparent` would pass through grey.
  const clear = `${halo.slice(0, 7)}00`;

  return (
    <View
      style={[
        !exact && (size === undefined ? styles.fluid : { width: size, height: size }),
        !exact && {
          backgroundImage: `radial-gradient(circle closest-side at center, ${halo} 0%, ${halo} 45%, ${clear} 100%)`,
        },
        style,
      ]}
    >
      <View
        style={[
          styles.fill,
          !exact && styles.inset,
          glow && {
            shadowColor: halo,
            shadowOffset: { width: 0, height: scheme === 'dark' ? 0 : 4 },
            shadowOpacity: 1,
            shadowRadius: 12,
          },
        ]}
      >
        <Image
          source={{ uri }}
          placeholder={placeholderUri === undefined ? undefined : { uri: placeholderUri }}
          contentFit="contain"
          placeholderContentFit="contain"
          recyclingKey={uri}
          transition={transition}
          accessible={accessibilityLabel !== undefined}
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
          style={styles.fill}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fluid: { width: '100%', aspectRatio: 1 },
  // The margin leaves room for the halo around the garment.
  inset: { margin: '6%' },
  fill: { flex: 1 },
});
