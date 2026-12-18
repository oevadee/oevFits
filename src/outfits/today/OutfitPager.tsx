import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { spacing } from '@/theme';
import type { Garment } from '@/wardrobe/types';

import type { DayOutfit } from '../types';
import { OutfitTile } from './OutfitTile';
import { PageDots } from './PageDots';

type Props = {
  /** Never empty. */
  outfits: DayOutfit[];
  garmentsOf: (outfit: DayOutfit) => Garment[];
  sentenceOf: (outfit: DayOutfit, position: number) => string | null;
  /** Of the screen. */
  width: number;
  tileHeight: number;
  busy: boolean;
  onOpen: (garment: Garment) => void;
  /** Locked in garments, which get a badge. */
  locked?: ReadonlySet<string>;
  /** A long press on a garment locks it in, or unlocks it. */
  onLock?: (garment: Garment) => void;
  onWear: (outfit: DayOutfit) => void;
  onReject: (outfit: DayOutfit) => void;
  /** Brings another set. Resolves to its ids, none when there are no others, or null when it could not look. */
  onMore: () => Promise<string[] | null>;
};

export function OutfitPager({
  outfits, garmentsOf, sentenceOf, width, tileHeight, busy, onOpen, locked, onLock, onWear, onReject, onMore,
}: Props) {
  const list = useRef<FlatList<DayOutfit>>(null);
  const offset = useRef(0);
  const dragging = useRef(false);
  // The outfit is remembered by id, since the list can change around it. Until a new one is in the
  // list, and after one has left it, `index` says which page is on screen.
  const [shown, setShown] = useState({ id: outfits[0]!.id, index: 0 });
  const [nothingNew, setNothingNew] = useState(false);
  /** While another set is on its way, which starts from its first page. */
  const [renewing, setRenewing] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const found = outfits.findIndex(({ id }) => id === shown.id);
  const index = found >= 0 ? found : renewing ? 0 : Math.min(shown.index, outfits.length - 1);
  const outfit = outfits[index]!;
  const sentence = sentenceOf(outfit, index);

  /** Brings the page of `outfit` on screen, whatever moved: the choice, the list or the width. */
  const align = useCallback(
    (animated: boolean) => {
      const target = index * width;
      if (Math.abs(offset.current - target) < 1) return;
      list.current?.scrollToOffset({ offset: target, animated });
    },
    [index, width],
  );
  useEffect(() => align(true), [align, outfits.length]);

  const show = (next: number) => setShown({ id: outfits[next]!.id, index: next });
  const follow = (x: number) => {
    offset.current = x;
    const page = Math.min(outfits.length - 1, Math.max(0, Math.round(x / width)));
    if (page !== index) show(page);
  };
  const more = async () => {
    setRenewing(true);
    let added: string[] | null = null;
    try {
      added = await onMore();
    } catch (cause) {
      // Like an answer of null: the pager must not stay waiting.
      console.error('Could not bring other outfits', cause);
    }
    // The screen may have closed meanwhile.
    if (!mounted.current) return;
    setRenewing(false);
    setNothingNew(added?.length === 0);
    const first = added?.[0];
    if (first !== undefined) setShown({ id: first, index: 0 });
  };
  // Pages off screen must hear about the new `index` too, and about locks.
  const extraData = useMemo(() => [index, locked], [index, locked]);

  return (
    <View style={styles.content}>
      <FlatList
        ref={list}
        testID="outfit-pager"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={outfits}
        extraData={extraData}
        keyExtractor={({ id }) => id}
        getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
        initialNumToRender={1}
        windowSize={3}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          dragging.current = true;
        }}
        // The sentence and the buttons belong to the page that fills most of the screen. While the
        // list scrolls by itself, the page is known already.
        onScroll={({ nativeEvent }) => {
          if (dragging.current) follow(nativeEvent.contentOffset.x);
          else offset.current = nativeEvent.contentOffset.x;
        }}
        onMomentumScrollEnd={({ nativeEvent }) => {
          dragging.current = false;
          follow(nativeEvent.contentOffset.x);
        }}
        // iOS cannot scroll to a page before it has the space for it.
        onContentSizeChange={() => align(false)}
        renderItem={({ item, index: page }) => (
          // VoiceOver reads only the page on screen, and then goes on to the actions.
          <View style={styles.page} accessibilityElementsHidden={page !== index}>
            <OutfitTile
              garments={garmentsOf(item)}
              width={width - 2 * spacing.md}
              height={tileHeight}
              title={`Outfit ${page + 1} of ${outfits.length}`}
              onOpen={onOpen}
              locked={locked}
              onLock={onLock}
            />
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
              // The next outfit moves up into this page.
              setShown({ id: outfit.id, index });
              onReject(outfit);
            }}
            style={styles.half}
          />
          <Button label="Show others" variant="secondary" disabled={busy} onPress={() => void more()} style={styles.half} />
        </View>
        {nothingNew ? (
          <Text variant="caption" color="textMuted" accessibilityRole="alert">
            {locked && locked.size > 0
              ? 'That is every outfit with your locked clothes.'
              : 'That is everything that fits today.'}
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
