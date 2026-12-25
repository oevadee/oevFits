import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { Button, Text } from '@/components';
import { OutfitTile } from '@/outfits/today/OutfitTile';
import { PageDots } from '@/outfits/today/PageDots';
import { radius, spacing, useTheme } from '@/theme';

import type { Post } from '../posts/api';
import { garmentsOfPost } from '../posts/garments';
import { useSignedUrls } from '../posts/signed';

/** The outfit as Today draws it, and the photo of it next to it when there is one. Swipe between them. */
export function PostCollage({ post, width, title }: { post: Post; width: number; title: string }) {
  const { colors } = useTheme();
  const garments = useMemo(() => garmentsOfPost(post.id, post.items), [post.id, post.items]);
  const paths = useMemo(
    () => [...post.items.map(({ path }) => path), ...(post.photoPath ? [post.photoPath] : [])],
    [post.items, post.photoPath],
  );
  const { urls, failed, retry } = useSignedUrls(paths);
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const height = Math.round(width * 1.15);
  const photo = post.photoPath ? urls.get(post.photoPath) : undefined;

  if (failed && urls.size === 0) {
    return (
      <View style={[styles.missing, { width, height: height / 2, backgroundColor: colors.surface }]}>
        <Text color="textMuted">The pictures could not be loaded.</Text>
        <Button label="Try again" variant="quiet" onPress={retry} />
      </View>
    );
  }
  const tile = (
    <OutfitTile
      garments={garments}
      width={width}
      height={height}
      title={title}
      uriOf={({ photo: { cutoutPath } }) => {
        const uri = urls.get(cutoutPath);
        return uri ? { uri } : null;
      }}
    />
  );
  if (!post.photoPath) return tile;
  return (
    <View style={styles.pages}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ width }}
        onMomentumScrollEnd={({ nativeEvent }) => setPage(Math.round(nativeEvent.contentOffset.x / width))}
      >
        {tile}
        <View style={[styles.photo, { width, height, backgroundColor: colors.surface }]}>
          {photo ? (
            <Image
              source={{ uri: photo, cacheKey: post.photoPath }}
              contentFit="cover"
              transition={150}
              accessibilityLabel="Photo of the outfit"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <ActivityIndicator color={colors.textMuted} />
          )}
        </View>
      </ScrollView>
      <PageDots
        index={page}
        count={2}
        onChange={(next) => {
          setPage(next);
          pager.current?.scrollTo({ x: next * width, animated: true });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pages: { gap: spacing.sm, alignItems: 'center' },
  photo: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: radius.xl, borderCurve: 'continuous' },
  missing: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radius.xl, borderCurve: 'continuous' },
});
