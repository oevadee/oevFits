import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { FRAME_RATIO } from '@oevfits/core/wardrobe/framing';
import type { Category } from '@oevfits/core/wardrobe/types';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { GuideOutline } from '@/camera';
import { Button } from '@/components';
import { spacing, useTheme } from '@/theme';

import { FramedGarment } from '../FramedGarment';

type Props = {
  uri: string;
  cutout: { width: number; height: number };
  category: Category;
  /** Buttons about the photo, next to the one that shows the outline. */
  children?: ReactNode;
};

/** The garment as the wardrobe will show it, but on the plain tile, so that a bad photo is noticed before saving. */
export function GarmentStage({ uri, cutout, category, children }: Props) {
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const [outlined, setOutlined] = useState(false);
  // Leaves part of the form in view, which shows that there is more below.
  const width = Math.round(Math.min(window.width - 2 * spacing.md, window.height * 0.45 * FRAME_RATIO));

  return (
    <View style={styles.container}>
      <FramedGarment
        uri={uri}
        cutout={cutout}
        category={category}
        width={width}
        behind={
          outlined ? (
            <View style={styles.outline}>
              <GuideOutline category={category} width={width} height={width / FRAME_RATIO} color={colors.text} />
            </View>
          ) : null
        }
        accessibilityLabel={`${CATEGORY_INFO[category].label}, without background`}
      />
      <View style={styles.buttons}>
        {children}
        <Button
          label={outlined ? 'Hide outline' : 'Show outline'}
          variant="quiet"
          onPress={() => setOutlined(!outlined)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.sm },
  outline: { ...StyleSheet.absoluteFill, opacity: 0.8, pointerEvents: 'none' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
