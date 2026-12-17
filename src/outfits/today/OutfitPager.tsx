import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { spacing } from '@/theme';
import type { Garment } from '@/wardrobe/types';

import type { DayOutfit } from '../types';
import { OutfitTile } from './OutfitTile';
import { PageDots } from './PageDots';

type Props = {
  outfits: DayOutfit[];
  garmentsOf: (outfit: DayOutfit) => Garment[];
  sentenceOf: (outfit: DayOutfit) => string | null;
  /** Of the screen. */
  width: number;
  tileHeight: number;
  busy: boolean;
  onOpen: (garment: Garment) => void;
  onWear: (outfit: DayOutfit) => void;
  onReject: (outfit: DayOutfit) => void;
  /** Resolves to how many outfits were added at the end. */
  onMore: () => Promise<number>;
};

export function OutfitPager({
  outfits, garmentsOf, sentenceOf, width, tileHeight, busy, onOpen, onWear, onReject, onMore,
}: Props) {
  const list = useRef<FlatList<DayOutfit>>(null);
  const [page, setPage] = useState(0);
  const [nothingNew, setNothingNew] = useState(false);
  // After "Not for me" on the last page there is one page less.
  const index = Math.min(page, outfits.length - 1);
  const outfit = outfits[index]!;
  const sentence = sentenceOf(outfit);

  const show = (next: number, animated = true) => {
    setPage(next);
    list.current?.scrollToOffset({ offset: next * width, animated });
  };
  const more = async () => {
    const first = outfits.length;
    const added = await onMore();
    setNothingNew(added === 0);
    // The new pages must exist before the list can go there.
    if (added > 0) requestAnimationFrame(() => show(first));
  };

  return (
    <View style={styles.content}>
      <FlatList
        ref={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={outfits}
        keyExtractor={({ id }) => id}
        getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
        initialNumToRender={1}
        windowSize={3}
        onMomentumScrollEnd={({ nativeEvent }) => setPage(Math.max(0, Math.round(nativeEvent.contentOffset.x / width)))}
        renderItem={({ item }) => (
          <View style={styles.page}>
            <OutfitTile garments={garmentsOf(item)} width={width - 2 * spacing.md} height={tileHeight} onOpen={onOpen} />
          </View>
        )}
      />
      <PageDots index={index} count={outfits.length} onChange={show} />
      <View style={styles.below}>
        {sentence ? <Text style={styles.sentence}>{sentence}</Text> : null}
        <Button label="Wear this" disabled={busy} onPress={() => onWear(outfit)} />
        <View style={styles.row}>
          <Button
            label="Not for me"
            variant="secondary"
            disabled={busy}
            accessibilityHint="Never suggests this combination again"
            onPress={() => {
              setPage(index);
              onReject(outfit);
            }}
            style={styles.half}
          />
          <Button label="Show others" variant="secondary" disabled={busy} onPress={() => void more()} style={styles.half} />
        </View>
        {nothingNew ? (
          <Text variant="caption" color="textMuted" accessibilityRole="alert">
            That is everything that fits today.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
  page: { paddingHorizontal: spacing.md },
  below: { paddingHorizontal: spacing.md, gap: spacing.sm },
  // Two lines, so the buttons stay put while swiping.
  sentence: { minHeight: 48 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  half: { flexGrow: 1, flexBasis: '45%' },
});
