import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, EmptyState, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import { loadMore, refreshFeed, useFeed } from '../posts/feed';
import { PostCard } from './PostCard';
import { PROBLEM_WORDS } from './words';

/** The posts of friends and your own, newest first. */
export function FeedView({ header }: { header: React.ReactElement }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { posts, loading, loadingMore, problem } = useFeed();
  const open = (id: string) => router.navigate({ pathname: '/post/[id]', params: { id } });

  return (
    <FlatList
      testID="feed"
      data={posts}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => <PostCard post={item} width={width - 2 * spacing.md} onOpen={() => open(item.id)} />}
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
          />
        )
      }
      ListFooterComponent={
        loadingMore ? <ActivityIndicator color={colors.textMuted} style={styles.spinner} /> : problem && posts.length > 0 ? (
          <Button label="Load more" variant="quiet" onPress={() => void loadMore()} />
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
