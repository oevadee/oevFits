import type { Garment } from '@oevfits/core/wardrobe/types';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, PixelRatio, StyleSheet, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { CARD, CARD_PX, ShareCard } from './ShareCard';

export type ShareOutfit = {
  garments: readonly Garment[];
  /** Such as 'Friday, 18 December'. */
  date: string;
  weather: string | null;
  /** What the share sheet says, such as 'Today’s outfit'. */
  title: string;
};

/** A picture that never loads should not keep the share sheet away. */
const LOAD_LIMIT = 4000;

/**
 * Draws a story-sized picture of an outfit off screen, captures it and opens the share sheet, from
 * where it goes to Instagram Stories, Messages or Photos. Put `card` anywhere in the screen.
 */
export function useShareOutfit(): { share: (outfit: ShareOutfit) => void; sharing: boolean; card: ReactNode } {
  const [outfit, setOutfit] = useState<ShareOutfit | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);
  /**
   * Drawing: the card is on its way, and the first of `onReady` and the time limit captures it.
   * Capturing: until the share sheet closes. Taps meanwhile do nothing.
   */
  const phase = useRef<'idle' | 'drawing' | 'capturing'>('idle');

  const capture = useCallback(async () => {
    if (phase.current !== 'drawing' || !outfit) return;
    phase.current = 'capturing';
    let uri: string | null = null;
    try {
      // One frame for the last picture to be drawn.
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)));
      const scale = PixelRatio.get();
      uri = await captureRef(ref, {
        format: 'jpg',
        quality: 0.92,
        result: 'tmpfile',
        width: CARD_PX.width / scale,
        height: CARD_PX.height / scale,
      });
      await Sharing.shareAsync(uri.startsWith('file://') ? uri : `file://${uri}`, {
        mimeType: 'image/jpeg',
        UTI: 'public.jpeg',
        dialogTitle: outfit.title,
      });
    } catch (error) {
      console.error('Could not share the outfit', error);
      Alert.alert('Could not share the outfit', 'Please try again.');
    } finally {
      if (uri) releaseCapture(uri);
      phase.current = 'idle';
      setOutfit(null);
    }
  }, [outfit]);

  useEffect(() => {
    if (!outfit) return;
    const limit = setTimeout(() => void capture(), LOAD_LIMIT);
    return () => clearTimeout(limit);
  }, [outfit, capture]);

  const share = useCallback((next: ShareOutfit) => {
    if (phase.current !== 'idle') return;
    phase.current = 'drawing';
    setOutfit(next);
  }, []);

  const card = outfit ? (
    <View pointerEvents="none" style={styles.offscreen}>
      <ShareCard
        ref={ref}
        garments={outfit.garments}
        date={outfit.date}
        weather={outfit.weather}
        onReady={() => void capture()}
      />
    </View>
  ) : null;

  return { share, sharing: outfit !== null, card };
}

const styles = StyleSheet.create({
  // Laid out and drawn, but out of sight.
  offscreen: { position: 'absolute', left: -2 * CARD.width, top: 0, width: CARD.width, height: CARD.height },
});
