import { FRAME_RATIO } from '@oevfits/core/wardrobe/framing';
import type { Category } from '@oevfits/core/wardrobe/types';
import { StyleSheet, View } from 'react-native';

import { GuideOutline } from '@/camera/guides';
import { Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import { GarmentTile } from '../FramedGarment';

type Props = {
  category: Category;
  /** Same as for `FramedGarment`, so nothing moves when the photo takes its place. */
  width: number;
  tile?: boolean;
  /** Shown below the outline where there is room for it. */
  caption?: string;
};

/** Stands in for a garment whose photo is not on this phone. */
export function PhotoPlaceholder({ category, width, tile = true, caption }: Props) {
  const { colors } = useTheme();
  const height = width / FRAME_RATIO;
  return (
    <View style={{ width, height }}>
      {tile ? <GarmentTile /> : null}
      <View style={styles.outline}>
        <GuideOutline category={category} width={width} height={height} color={colors.text} />
      </View>
      {caption ? (
        <Text variant="caption" maxFontSizeMultiplier={1.5} style={styles.caption}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outline: { opacity: 0.35 },
  caption: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.sm, textAlign: 'center' },
});
