import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { dateInWords } from '@/ratings/ui/dates';
import { minTouch, spacing, useTheme } from '@/theme';
import { useCalendarDate } from '@/weather/date';

import { nameOf } from '../friends/names';
import type { Post } from '../posts/api';
import { toggleHeart } from '../posts/feed';
import { PROBLEM_WORDS } from '../problems';
import { Avatar } from './Avatar';
import { PostCollage } from './PostCollage';

type Props = {
  post: Post;
  width: number;
  /** Opens the post with its comments, by id. Left out on the post's own screen. */
  onOpen?: (id: string) => void;
  /** Hearts the post. By default through the feed. */
  onHeart?: () => Promise<string | null>;
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** A Fit check post: who, when, the outfit, and its hearts and comments. Draws again only when a prop changes. */
export const PostCard = memo(function PostCard({ post, width, onOpen: openId, onHeart }: Props) {
  const { colors } = useTheme();
  const router = useRouter();
  const today = useCalendarDate();
  const [problem, setProblem] = useState<string | null>(null);
  const who = post.mine ? 'You' : nameOf(post);
  const when = dateInWords(post.date, today);
  const onOpen = openId ? () => openId(post.id) : undefined;

  const heart = async () => {
    setProblem(null);
    const failed = onHeart ? await onHeart() : await toggleHeart(post).then((result) => (result ? PROBLEM_WORDS[result] : null));
    if (failed) setProblem(failed);
  };

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={`${who}, ${when}`}
        disabled={!onOpen}
        onPress={onOpen}
        style={styles.header}
      >
        <Avatar person={post} size={32} />
        <View style={styles.grow}>
          <Text numberOfLines={1} style={styles.name}>{who}</Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {post.weather ? `${when} \u00B7 ${post.weather.text}` : when}
          </Text>
        </View>
      </Pressable>
      <PostCollage post={post} width={width} title={`${who}, ${when}`} />
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={post.hearted ? 'Remove your heart' : 'Heart this fit'}
          accessibilityValue={{ text: plural(post.hearts, 'heart', 'hearts') }}
          onPress={() => void heart()}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Image
            source={post.hearted ? 'sf:heart.fill' : 'sf:heart'}
            tintColor={post.hearted ? colors.danger : colors.text}
            style={styles.icon}
          />
          {post.hearts > 0 ? <Text>{post.hearts}</Text> : null}
        </Pressable>
        {onOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={post.comments > 0 ? `Comments, ${post.comments}` : 'Comment'}
            onPress={onOpen}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Image source="sf:bubble.right" tintColor={colors.text} style={styles.icon} />
            {post.comments > 0 ? <Text>{post.comments}</Text> : null}
          </Pressable>
        ) : null}
        {post.mine ? null : (
          <Button
            label="Steal the look"
            variant="quiet"
            accessibilityHint="Builds the closest outfit from your own clothes"
            onPress={() => router.navigate({ pathname: '/steal/[id]', params: { id: post.id } })}
            style={styles.steal}
          />
        )}
      </View>
      {problem ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: minTouch },
  grow: { flex: 1 },
  name: { fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: -spacing.sm },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: minTouch, minWidth: minTouch },
  pressed: { opacity: 0.6 },
  steal: { marginLeft: 'auto' },
  icon: { width: 24, height: 22 },
});
