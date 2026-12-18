import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Screen, Text, TextField } from '@/components';
import { CloudCallError } from '@/sync';
import { spacing, useTheme } from '@/theme';

import { nameOf } from '../friends/api';
import * as api from '../posts/api';
import type { Comment, Post } from '../posts/api';
import { getFeed, removePost, updatePost } from '../posts/feed';
import { unshareDay } from '../posts/shared';
import { PostCard } from './PostCard';
import { PROBLEM_WORDS } from './words';

const wordsFor = (error: unknown) => PROBLEM_WORDS[error instanceof CloudCallError ? error.problem : 'unavailable'];

/** One post with its comments. */
export function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [post, setPost] = useState<Post | null | undefined>(() => getFeed().posts.find((entry) => entry.id === postId));
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const load = useCallback(async () => {
    setProblem(null);
    try {
      const [fresh, list] = await Promise.all([api.fetchPost(postId), api.fetchComments(postId)]);
      setPost(fresh);
      setComments(list);
      if (fresh) updatePost(postId, fresh);
      else removePost(postId);
    } catch (error) {
      setProblem(wordsFor(error));
    }
  }, [postId]);

  useEffect(() => {
    void load();
  }, [load]);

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
          <EmptyState title="This fit could not be loaded" body={problem} action={{ label: 'Try again', onPress: () => void load() }} />
        ) : (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading" style={styles.fill} />
        )}
      </Screen>
    );
  }

  const heart = async (): Promise<string | null> => {
    const on = !post.hearted;
    const before = post;
    setPost({ ...post, hearted: on, hearts: Math.max(0, post.hearts + (on ? 1 : -1)) });
    try {
      const hearts = await api.setHeart(post.id, on);
      setPost((current) => (current ? { ...current, hearted: on, hearts } : current));
      updatePost(post.id, { hearted: on, hearts });
      return null;
    } catch (error) {
      setPost(before);
      return wordsFor(error);
    }
  };

  const send = async () => {
    const body = typed.trim();
    if (!body || sending) return;
    setSending(true);
    setProblem(null);
    try {
      await api.addComment(post.id, body);
      setTyped('');
      const list = await api.fetchComments(post.id);
      setComments(list);
      setPost((current) => (current ? { ...current, comments: list.length } : current));
      updatePost(post.id, { comments: list.length });
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);
    } catch (error) {
      setProblem(wordsFor(error));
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
            const list = (comments ?? []).filter(({ id: other }) => other !== comment.id);
            setComments(list);
            setPost((current) => (current ? { ...current, comments: list.length } : current));
            updatePost(post.id, { comments: list.length });
          } catch (error) {
            setProblem(wordsFor(error));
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
          } else setProblem(result === 'failed' ? PROBLEM_WORDS.unavailable : PROBLEM_WORDS[result]);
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
          {comments === null ? (
            problem ? null : <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading the comments" />
          ) : comments.length === 0 ? (
            <Text color="textMuted">No comments yet.</Text>
          ) : (
            comments.map((comment) => (
              <Pressable
                key={comment.id}
                accessibilityHint={comment.canDelete ? 'Touch and hold to delete' : undefined}
                accessibilityActions={comment.canDelete ? [{ name: 'delete', label: 'Delete' }] : undefined}
                onAccessibilityAction={() => remove(comment)}
                onLongPress={comment.canDelete ? () => remove(comment) : undefined}
                style={styles.comment}
              >
                <Text>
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
  comment: { paddingVertical: spacing.xs },
  bold: { fontWeight: '600' },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1, maxHeight: 120 },
});
