import type { Garment } from '@oevfits/core/wardrobe/types';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, type ComponentRef, type Ref } from 'react';
import { Text, View, StyleSheet } from 'react-native';

import { layOut } from '@/outfits/today/layout';
import { radius, type as typeScale, useTheme } from '@/theme';
import { resolveUri } from '@/wardrobe/storage';

/** In points. Captured at 3x, so 1080 by 1920 px: the size of an Instagram story. */
export const CARD = { width: 360, height: 640 } as const;
export const CARD_PX = { width: 1080, height: 1920 } as const;

/**
 * The clothes lie on the colour theme's tile, as in the app. White text on a dark veil reads on
 * every theme's tile.
 */
const INK = '#FFFFFF';
const VEIL = 'rgba(0, 0, 0, 0.32)';

const TOP = 112;
const BOTTOM = 96;

type Props = {
  garments: readonly Garment[];
  /** Such as 'Friday, 18 December'. */
  date: string;
  /** Such as 'Feels like 3° · Dry'. */
  weather: string | null;
  /** Once every picture on it has loaded or failed, so it can be captured. */
  onReady: () => void;
  ref?: Ref<ComponentRef<typeof View>>;
};

/** The outfit as a story: the collage on the theme's tile, the day, its weather and a small mark. */
export function ShareCard({ garments, date, weather, onReady, ref }: Props) {
  const { colors } = useTheme();
  const placed = useMemo(
    () => layOut(garments, { width: CARD.width, height: CARD.height - TOP - BOTTOM }),
    [garments],
  );

  // Each picture counts once, loaded or not, so one broken photo never holds the share back.
  const waiting = useRef(new Set<string>());
  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
  }, [onReady]);
  useEffect(() => {
    waiting.current = new Set(placed.map(({ garment }) => garment.id));
    if (waiting.current.size === 0) ready.current();
  }, [placed]);
  const done = (key: string) => () => {
    if (!waiting.current.delete(key)) return;
    if (waiting.current.size === 0) ready.current();
  };

  return (
    <View
      ref={ref}
      collapsable={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.card, { backgroundColor: colors.garmentTile }]}
    >
      <View style={styles.top}>
        <View style={styles.label}>
          <Text allowFontScaling={false} style={styles.date}>
            {date}
          </Text>
          {weather ? (
            <Text allowFontScaling={false} style={styles.weather}>
              {weather}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.collage}>
        {placed.map(({ garment, shape }) => (
          <Image
            key={garment.id}
            source={{ uri: resolveUri(garment.photo.cutoutPath) }}
            contentFit="contain"
            transition={0}
            onLoad={done(garment.id)}
            onError={done(garment.id)}
            style={[styles.piece, shape]}
          />
        ))}
      </View>
      <View style={styles.bottom}>
        <View style={styles.mark}>
          <Text allowFontScaling={false} style={styles.markText}>
            oevFits
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: CARD.width, height: CARD.height, overflow: 'hidden' },
  top: { height: TOP, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 },
  label: {
    alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.lg, backgroundColor: VEIL,
  },
  date: { ...typeScale.heading, color: INK },
  weather: { ...typeScale.caption, color: INK, marginTop: 2 },
  collage: { flex: 1 },
  piece: { position: 'absolute' },
  bottom: { height: BOTTOM, alignItems: 'center', justifyContent: 'center' },
  mark: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.full, backgroundColor: VEIL },
  markText: { ...typeScale.caption, fontWeight: '600', letterSpacing: 1, color: INK },
});
