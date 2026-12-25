import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, Card, EmptyState, Row, Rows, Screen, Text } from '@/components';
import { radius, spacing, useTheme } from '@/theme';

import type { ActivityItem } from '../activity/api';
import { loadActivity } from '../activity/store';
import { ago, sentenceOf } from '../activity/words';
import { avatarOf, nameOf } from '../friends/names';
import { acceptRequest, declineRequest } from '../friends/store';
import { useSignedUrls } from '../posts/signed';
import { PROBLEM_WORDS } from '../problems';
import { RequestButtons } from './RequestButtons';

const THUMB = 44;
/** About two lines. The fit shows the whole comment. */
const MAX_SENTENCE = 70;

const shortened = (sentence: string) =>
  sentence.length > MAX_SENTENCE ? `${sentence.slice(0, MAX_SENTENCE - 1).trimEnd()}\u2026` : sentence;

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
        <Card title="Friend requests">
          <Rows>
            {requests.map((item) => (
              <View key={`request-${item.actor.userId}`}>
                <Row
                  title={sentenceOf(item)}
                  lines={[ago(item.at, now)]}
                  picture={<Avatar {...avatarOf(item.actor)} size={44} />}
                />
                <RequestButtons
                  name={nameOf(item.actor)}
                  busy={busy === item.actor.userId}
                  onAccept={() => void answer(item, true)}
                  onDecline={() => void answer(item, false)}
                />
              </View>
            ))}
          </Rows>
        </Card>
      ) : null}
      {rest.length > 0 ? (
        <Card title={requests.length > 0 ? 'Earlier' : undefined}>
          <Rows>
            {rest.map((item) => {
              const thumbnail = item.post?.thumbnail ? urls.get(item.post.thumbnail) : undefined;
              return (
                <Row
                  key={item.commentId ?? `${item.kind}-${item.post?.id ?? item.actor.userId}`}
                  title={shortened(sentenceOf(item))}
                  lines={[ago(item.at, now)]}
                  picture={<Avatar {...avatarOf(item.actor)} size={44} />}
                  label={`${sentenceOf(item)}, ${ago(item.at, now)}`}
                  onPress={item.post ? () => open(item) : undefined}
                >
                  {item.post ? (
                    <View style={[styles.thumb, { backgroundColor: colors.background }]}>
                      {thumbnail ? (
                        <Image source={{ uri: thumbnail, cacheKey: item.post.thumbnail ?? undefined }} contentFit="contain" style={styles.fill} />
                      ) : null}
                    </View>
                  ) : null}
                </Row>
              );
            })}
          </Rows>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden' },
});
