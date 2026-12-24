import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, Button, EmptyState, Screen, Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';

import type { ActivityItem } from '../activity/api';
import { loadActivity } from '../activity/store';
import { ago, sentenceOf } from '../activity/words';
import { avatarOf, nameOf } from '../friends/names';
import { acceptRequest, declineRequest } from '../friends/store';
import { useSignedUrls } from '../posts/signed';
import { PROBLEM_WORDS } from '../problems';

const THUMB = 44;

/** Everything that happened to you, newest first, with friend requests on top. */
export function ActivityScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Only the answer to the latest load counts, and none once the screen is gone. */
  const latest = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const asked = ++latest.current;
    const result = await loadActivity();
    if (asked !== latest.current || !mounted.current) return;
    if ('items' in result) {
      setItems(result.items);
      setProblem(null);
    } else setProblem(PROBLEM_WORDS[result.problem]);
  }, []);

  // Also when coming back, such as from a fit opened here.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const thumbnails = useMemo(
    () => [...new Set((items ?? []).flatMap(({ post }) => (post?.thumbnail ? [post.thumbnail] : [])))],
    [items],
  );
  const { urls } = useSignedUrls(thumbnails);

  const answer = async (item: ActivityItem, accept: boolean) => {
    if (busy) return;
    const { userId } = item.actor;
    setBusy(userId);
    setProblem(null);
    const result = await (accept ? acceptRequest : declineRequest)(userId);
    if (!mounted.current) return;
    setBusy(null);
    if (result !== 'ok') return setProblem(PROBLEM_WORDS[result]);
    // Answered: gone at once, even when the list cannot be loaded again right now.
    setItems((current) => current && current.filter(({ kind, actor }) => !(kind === 'request' && actor.userId === userId)));
    await load();
  };

  if (items === null) {
    return (
      <Screen>
        {problem ? (
          <EmptyState title="Activity could not be loaded" body={problem} action={{ label: 'Try again', onPress: () => void load() }} />
        ) : (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading" style={styles.fill} />
        )}
      </Screen>
    );
  }
  if (items.length === 0) {
    return (
      <Screen>
        <EmptyState title="Nothing yet" body="Friend requests, hearts and comments on your fits show up here." />
      </Screen>
    );
  }

  const requests = items.filter(({ kind }) => kind === 'request');
  const rest = items.filter(({ kind }) => kind !== 'request');
  const now = Date.now();
  const open = (item: ActivityItem) => item.post && router.navigate({ pathname: '/post/[id]', params: { id: item.post.id } });

  return (
    <ScrollView
      testID="activity"
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} tintColor={colors.textMuted} />}
      contentContainerStyle={styles.content}
    >
      {problem ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      {requests.length > 0 ? (
        <View style={styles.section}>
          <Text variant="heading">Friend requests</Text>
          {requests.map((item) => (
            <View key={`request-${item.actor.userId}`} style={styles.row}>
              <Avatar {...avatarOf(item.actor)} size={40} />
              <View style={styles.grow} accessible accessibilityLabel={`${sentenceOf(item)}, ${ago(item.at, now)}`}>
                <Text numberOfLines={2}>{sentenceOf(item)}</Text>
                <Text variant="caption" color="textMuted">{ago(item.at, now)}</Text>
              </View>
              <Button label="Accept" variant="soft" accessibilityLabel={`Accept ${nameOf(item.actor)}`} onPress={() => void answer(item, true)} loading={busy === item.actor.userId} />
              <Button label="Decline" accessibilityLabel={`Decline ${nameOf(item.actor)}`} variant="quiet" onPress={() => void answer(item, false)} disabled={busy === item.actor.userId} />
            </View>
          ))}
        </View>
      ) : null}
      {rest.length > 0 ? (
        <View style={styles.section}>
          {requests.length > 0 ? <Text variant="heading">Earlier</Text> : null}
          {rest.map((item) => {
            const thumbnail = item.post?.thumbnail ? urls.get(item.post.thumbnail) : undefined;
            const key = item.commentId ?? `${item.kind}-${item.post?.id ?? item.actor.userId}`;
            return (
              <Pressable
                key={key}
                accessibilityRole={item.post ? 'button' : undefined}
                accessibilityLabel={`${sentenceOf(item)}, ${ago(item.at, now)}`}
                accessibilityHint={item.post ? 'Opens the fit' : undefined}
                disabled={!item.post}
                onPress={() => open(item)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Avatar {...avatarOf(item.actor)} size={40} />
                <View style={styles.grow}>
                  <Text numberOfLines={2}>{sentenceOf(item)}</Text>
                  <Text variant="caption" color="textMuted">{ago(item.at, now)}</Text>
                </View>
                {item.post ? (
                  <View style={[styles.thumb, { backgroundColor: colors.surface }]}>
                    {thumbnail ? (
                      <Image source={{ uri: thumbnail, cacheKey: item.post.thumbnail ?? undefined }} contentFit="contain" style={styles.fillImage} />
                    ) : null}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.xl },
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: THUMB + spacing.sm },
  grow: { flex: 1 },
  pressed: { opacity: 0.6 },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden' },
  fillImage: { flex: 1 },
});
