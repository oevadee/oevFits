import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CutoutImage, Segmented } from '@/components';
import { palettes, radius, spacing, useTheme, type ColorScheme } from '@/theme';

type Backdrop = ColorScheme | 'checks' | 'original';

const BACKDROPS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'checks', label: 'Checks' },
  { value: 'original', label: 'Original' },
] as const satisfies readonly { value: Backdrop; label: string }[];

type Props = { cutoutUri: string; originalUri: string };

/** One frame for the cutout on each background and the original, so edges are easy to compare. */
export function GarmentPreview({ cutoutUri, originalUri }: Props) {
  const { colors, scheme } = useTheme();
  const [backdrop, setBackdrop] = useState<Backdrop>(scheme);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.frame,
          {
            backgroundColor:
              backdrop === 'dark' || backdrop === 'light'
                ? palettes[backdrop].background
                : colors.background,
          },
          // The other theme's background needs an edge of its own.
          backdrop !== scheme && backdrop !== 'original' && styles.clipped,
        ]}
      >
        {backdrop === 'checks' ? <Checks /> : null}
        {backdrop === scheme ? (
          <CutoutImage uri={cutoutUri} accessibilityLabel="Cutout" />
        ) : (
          <Image
            source={{ uri: backdrop === 'original' ? originalUri : cutoutUri }}
            contentFit="contain"
            accessible
            accessibilityRole="image"
            accessibilityLabel={backdrop === 'original' ? 'Original photo' : 'Cutout'}
            style={[styles.image, backdrop !== 'original' && styles.inset]}
          />
        )}
      </View>
      <Segmented label="Show on" options={BACKDROPS} value={backdrop} onChange={setBackdrop} />
    </View>
  );
}

const CELLS = Array.from({ length: 16 }, (_, index) => index);

function Checks() {
  const { colors } = useTheme();
  return (
    <View
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {CELLS.map((row) => (
        <View key={row} style={styles.row}>
          {CELLS.map((column) => (
            <View
              key={column}
              style={[
                styles.cell,
                { backgroundColor: (row + column) % 2 === 0 ? colors.surface : colors.line },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  frame: { width: '100%', aspectRatio: 1 },
  clipped: { borderRadius: radius.lg, overflow: 'hidden' },
  image: { flex: 1 },
  // Same margin as CutoutImage, so the garment stays put when the background changes.
  inset: { margin: '6%' },
  row: { flex: 1, flexDirection: 'row' },
  cell: { flex: 1 },
});
