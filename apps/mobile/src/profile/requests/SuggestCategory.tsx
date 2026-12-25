import { existingCategory, NAME_MAX, NAME_MIN, RESULT_WORDS, STATUS_WORDS, type CategoryRequest } from '@oevfits/core/profile/requests/rules';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text, TextField } from '@/components';
import { problemOf } from '@/social/problems';
import { useSyncStatus, type CloudCallProblem } from '@/sync';
import { spacing } from '@/theme';

import { fetchMyRequests, requestCategory } from './api';

const PROBLEMS: Record<CloudCallProblem, string> = {
  offline: 'No connection. Try again when you are online.',
  'signed-out': 'Sign in again to send a suggestion.',
  unavailable: 'That didn’t send. Try again in a moment.',
};

/** Settings > Categories: ask for a kind of clothes the app doesn't have yet, and see what came of it. */
export function SuggestCategory() {
  const { email } = useSyncStatus();
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const [mine, setMine] = useState<CategoryRequest[]>([]);
  const busy = useRef(false);

  const load = useCallback(() => {
    fetchMyRequests().then(setMine, () => {});
  }, []);
  useEffect(() => {
    if (email) load();
  }, [email, load]);

  if (!email) {
    return <Text variant="caption" color="textMuted">Sign in to suggest a category we don’t have yet.</Text>;
  }

  const name = typed.trim();
  const already = existingCategory(name);
  const tooShort = name.length < NAME_MIN;

  const submit = async () => {
    if (busy.current || tooShort || already) return;
    busy.current = true;
    setSending(true);
    setMessage(null);
    try {
      const result = await requestCategory(name);
      if (result === 'sent') {
        setTyped('');
        setMessage({ text: `“${name}” is on its way.`, problem: false });
        load();
      } else {
        setMessage({
          text: RESULT_WORDS[result],
          problem: true,
        });
      }
    } catch (error) {
      setMessage({ text: PROBLEMS[problemOf(error)], problem: true });
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Missing something?</Text>
      <View style={styles.row}>
        <TextField
          accessibilityLabel="Category to suggest"
          placeholder="Suggest a category"
          autoCapitalize="sentences"
          maxLength={NAME_MAX}
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
          value={typed}
          onChangeText={(text) => {
            setTyped(text);
            setMessage(null);
          }}
          editable={!sending}
          style={styles.grow}
        />
        <Button label="Send" variant="soft" onPress={() => void submit()} loading={sending} disabled={!sending && (tooShort || !!already)} />
      </View>
      {already ? (
        <Text variant="caption" color="textMuted">{already} is here already. Switch it on above.</Text>
      ) : message ? (
        <Text variant="caption" color={message.problem ? 'danger' : 'textMuted'} accessibilityRole={message.problem ? 'alert' : undefined}>
          {message.text}
        </Text>
      ) : null}
      {mine.length > 0 && (
        <View style={styles.list}>
          {mine.map((request) => (
            <View key={request.id} style={styles.item}>
              <Text style={styles.grow}>{request.name}</Text>
              <Text variant="caption" color={request.status === 'approved' ? 'accent' : 'textMuted'}>
                {STATUS_WORDS[request.status]}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, marginTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontWeight: '600' },
  grow: { flex: 1 },
  list: { gap: spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
