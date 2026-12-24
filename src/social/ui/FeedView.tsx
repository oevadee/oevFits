import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, useWindowDimensions, View, type ListRenderItem } from 'react-native';

import { Button, EmptyState, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import type { Post } from '../posts/api';
import { loadMore, refreshFeed, useFeed } from '../posts/feed';
import { PROBLEM_WORDS } from '../problems';
import { PostCard } from './PostCard';

/** The posts of friends and your own, newest first. */
export function FeedView({ header }: { header: React.ReactElement }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { posts, loading, loadingMore, problem, moreProblem } = useFeed();
  const cardWidth = width - 2 * spacing.md;
  const open = useCallback((id: string) => router.navigate({ pathname: '/post/[id]', params: { id } }), [router]);
  const renderItem = useCallback<ListRenderItem<Post>>(
    ({ item }) => <PostCard post={item} width={cardWidth} onOpen={open} />,
    [cardWidth, open],
  );

  return (
    <FlatList
      testID="feed"
      data={posts}
      keyExtractor={({ id }) => id}
      renderItem={renderItem}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          {problem && posts.length > 0 ? (
            <Text variant="caption" color="textMuted">{`${PROBLEM_WORDS[problem]} Showing what loaded before.`}</Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading the feed" style={styles.spinner} />
        ) : problem ? (
          <EmptyState title="The feed could not be loaded" body={PROBLEM_WORDS[problem]} action={{ label: 'Try again', onPress: () => void refreshFeed() }} />
        ) : (
          <EmptyState
            title="No fits yet"
            body="Wear an outfit on Today and tap Share with friends. Your friends' fits show up here too."
            action={{ label: 'Go to Today', onPress: () => router.navigate('/') }}
          />
        )
      }
      ListFooterComponent={
        loadingMore ? <ActivityIndicator color={colors.textMuted} style={styles.spinner} /> : moreProblem ? (
          <View style={styles.header}>
            <Text variant="caption" color="textMuted">{PROBLEM_WORDS[moreProblem]}</Text>
            <Button label="Load more" variant="quiet" onPress={() => void loadMore()} />
          </View>
        ) : undefined
      }
      onEndReachedThreshold={1}
      onEndReached={() => void loadMore()}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refreshFeed()} tintColor={colors.textMuted} />}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { padding: spacing.md, gap: spacing.xl, flexGrow: 1 },
  header: { gap: spacing.sm },
  spinner: { marginTop: spacing.xl },
});
