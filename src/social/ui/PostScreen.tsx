import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Screen, Text, TextField } from '@/components';
import { spacing, useTheme } from '@/theme';

import { nameOf } from '../friends/names';
import * as api from '../posts/api';
import type { Comment } from '../posts/api';
import { removePost, toggleHeart } from '../posts/feed';
import { unshareDay } from '../posts/shared';
import { usePost } from '../posts/usePost';
import { PROBLEM_WORDS, wordsFor } from '../problems';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';

/** One post with its comments. */
export function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { post, problem: loadProblem, retry, update } = usePost(postId);
  const [comments, setComments] = useState<{ postId: string; list: Comment[] } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const shown = comments?.postId === postId ? comments.list : null;
  const problem = failure ?? (loadProblem ? PROBLEM_WORDS[loadProblem] : null);

  useEffect(() => {
    let active = true;
    api.fetchComments(postId).then(
      (list) => active && setComments({ postId, list }),
      (error: unknown) => active && setFailure(wordsFor(error)),
    );
    return () => {
      active = false;
    };
  }, [postId, attempt]);

  const load = () => {
    setFailure(null);
    retry();
    setAttempt((value) => value + 1);
  };

  if (post === null) {
    return (
      <Screen>
        <EmptyState title="This fit is gone" body="Its owner took it back, or you are no longer friends." />
      </Screen>
    );
  }
  if (post === undefined) {
    return (
      <Screen>
        {problem ? (
          <EmptyState title="This fit could not be loaded" body={problem} action={{ label: 'Try again', onPress: load }} />
        ) : (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading" style={styles.fill} />
        )}
      </Screen>
    );
  }

  const heart = async (): Promise<string | null> => {
    const failed = await toggleHeart(post, update);
    return failed ? PROBLEM_WORDS[failed] : null;
  };

  const showComments = (list: Comment[]) => {
    setComments({ postId: post.id, list });
    update({ comments: list.length });
  };

  const send = async () => {
    const body = typed.trim();
    if (!body || sending) return;
    setSending(true);
    setFailure(null);
    try {
      await api.addComment(post.id, body);
      setTyped('');
      showComments(await api.fetchComments(post.id));
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);
    } catch (error) {
      setFailure(wordsFor(error));
    } finally {
      setSending(false);
    }
  };

  const remove = (comment: Comment) =>
    Alert.alert('Delete this comment?', comment.body, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteComment(comment.id);
            showComments((shown ?? []).filter(({ id: other }) => other !== comment.id));
          } catch (error) {
            setFailure(wordsFor(error));
          }
        },
      },
    ]);

  const unshare = () =>
    Alert.alert('Take this fit back?', 'Your friends stop seeing it, with its hearts and comments.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unshare',
        style: 'destructive',
        onPress: async () => {
          const result = await unshareDay(post.date);
          if (result === 'ok') {
            removePost(post.id);
            router.back();
          } else setFailure(result === 'failed' ? PROBLEM_WORDS.unavailable : PROBLEM_WORDS[result]);
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={100} style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.content}
      >
        <PostCard post={post} width={width - 2 * spacing.md} onHeart={heart} />
        {post.mine ? <Button label="Unshare" variant="quiet" onPress={unshare} style={styles.start} /> : null}
        <View style={styles.comments}>
          <Text variant="heading">Comments</Text>
          {shown === null ? (
            problem ? null : <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading the comments" />
          ) : shown.length === 0 ? (
            <Text color="textMuted">No comments yet.</Text>
          ) : (
            shown.map((comment) => (
              <Pressable
                key={comment.id}
                accessibilityHint={comment.canDelete ? 'Touch and hold to delete' : undefined}
                accessibilityActions={comment.canDelete ? [{ name: 'delete', label: 'Delete' }] : undefined}
                onAccessibilityAction={() => remove(comment)}
                onLongPress={comment.canDelete ? () => remove(comment) : undefined}
                style={styles.comment}
              >
                <Avatar person={comment} size={28} />
                <Text style={styles.commentText}>
                  <Text style={styles.bold}>{nameOf(comment)}</Text> {comment.body}
                </Text>
              </Pressable>
            ))
          )}
          {problem ? (
            <Text variant="caption" color="danger" accessibilityRole="alert">
              {problem}
            </Text>
          ) : null}
        </View>
      </ScrollView>
      <SafeAreaView edges={typing ? [] : ['bottom']} style={[styles.composer, { borderTopColor: colors.line }]}>
        <TextField
          accessibilityLabel="Add a comment"
          placeholder="Add a comment"
          autoCapitalize="sentences"
          autoCorrect
          spellCheck
          multiline
          maxLength={api.COMMENT_MAX}
          value={typed}
          onChangeText={setTyped}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          style={styles.grow}
        />
        <Button label="Send" onPress={() => void send()} loading={sending} disabled={!sending && !typed.trim()} />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md },
  start: { alignSelf: 'flex-start' },
  comments: { gap: spacing.sm },
  comment: { paddingVertical: spacing.xs, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  commentText: { flex: 1, paddingTop: 4 },
  bold: { fontWeight: '600' },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1, maxHeight: 120 },
});
