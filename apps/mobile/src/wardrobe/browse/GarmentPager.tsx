import { FRAME_RATIO } from '@oevfits/core/wardrobe/framing';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { usePhotoState } from '@/sync/ui/usePhotoState';
import { radius } from '@/theme';

import { FramedGarment, GarmentTile } from '../FramedGarment';
import { resolveUri } from '../storage';
import { PHOTO_LABELS, spokenName } from './labels';
import { pageAt } from './pager';
import { PhotoPlaceholder } from './PhotoPlaceholder';

type Props = {
  pages: Garment[];
  /** Page on screen. */
  index: number;
  /** Of the panel, which is also one page. */
  width: number;
  onShow: (id: string) => void;
};

/** Swipes through garments over one fixed panel. Only the garments move. */
export function GarmentPager({ pages, index, width, onShow }: Props) {
  const list = useRef<FlatList<Garment>>(null);
  // The page the list is scrolled to, which lags behind `index` after a delete or an action.
  const scrolledTo = useRef(index);
  const [opening] = useState({ index, offset: { x: index * width, y: 0 } });

  useLayoutEffect(() => {
    if (scrolledTo.current === index) return;
    scrolledTo.current = index;
    list.current?.scrollToOffset({ offset: index * width, animated: false });
  }, [index, width]);

  const follow = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = pageAt(nativeEvent.contentOffset.x, width, pages.length);
    if (next === scrolledTo.current) return;
    scrolledTo.current = next;
    const garment = pages[next];
    if (garment) onShow(garment.id);
  };

  const garment = pages[index];
  const previous = pages[index - 1];
  const next = pages[index + 1];
  const describe = (item: Garment, at: number) => `${spokenName(item)}, ${at + 1} of ${pages.length}`;

  const act = ({ nativeEvent }: AccessibilityActionEvent) => {
    const step = nativeEvent.actionName === 'next' ? 1 : -1;
    const target = pages[index + step];
    if (!target) return;
    onShow(target.id);
    AccessibilityInfo.announceForAccessibility(describe(target, index + step));
  };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={garment && describe(garment, index)}
      accessibilityActions={[
        ...(next ? [{ name: 'next', label: 'Next garment' }] : []),
        ...(previous ? [{ name: 'previous', label: 'Previous garment' }] : []),
      ]}
      onAccessibilityAction={act}
      style={[styles.panel, { width, height: width / FRAME_RATIO }]}
    >
      <GarmentTile />
      <FlatList
        ref={list}
        testID="garment-pager"
        data={pages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={follow}
        keyExtractor={(item) => item.id}
        getItemLayout={(_, at) => ({ length: width, offset: width * at, index: at })}
        // iOS starts at `contentOffset`, so the first frame is already the tapped garment.
        // `initialScrollIndex` then only says which pages to render first: it and both neighbours.
        contentOffset={opening.offset}
        initialScrollIndex={Math.max(0, opening.index - 1)}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={5}
        renderItem={({ item }) => <Page garment={item} width={width} />}
      />
    </View>
  );
}

function Page({ garment: { photo, category }, width }: { garment: Garment; width: number }) {
  const state = usePhotoState(photo.cutoutPath);
  if (state !== 'here') {
    return <PhotoPlaceholder category={category} width={width} tile={false} caption={PHOTO_LABELS[state]} />;
  }
  return (
    <FramedGarment
      uri={resolveUri(photo.cutoutPath)}
      thumbnailUri={resolveUri(photo.thumbnailPath)}
      cutout={photo}
      category={category}
      width={width}
      tile={false}
    />
  );
}

const styles = StyleSheet.create({
  // Garments slide in from behind the edge of the panel.
  panel: { alignSelf: 'center', overflow: 'hidden', borderRadius: radius.xl, borderCurve: 'continuous' },
});
