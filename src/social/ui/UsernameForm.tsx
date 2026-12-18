import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text, TextField } from '@/components';
import { spacing } from '@/theme';

import { claimUsername } from '../friends/store';
import { PROBLEM_WORDS } from '../problems';
import { cleanUsername, USERNAME_MAX, usernameProblem } from '../username';

/** Picks a username, or changes it. Friends find each other by it. */
export function UsernameForm({ current, onDone }: { current?: string; onDone?: () => void }) {
  const [typed, setTyped] = useState(current ?? '');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  const name = cleanUsername(typed);
  const invalid = name.length > 0 ? usernameProblem(name) : null;
  const unchanged = current !== undefined && name === current;

  const submit = async () => {
    if (busy.current || invalid || !name || unchanged) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    const result = await claimUsername(name);
    busy.current = false;
    setSending(false);
    if (result === 'ok') return onDone?.();
    setProblem(
      result === 'taken'
        ? `@${name} is taken. Try another.`
        : result === 'invalid'
          ? 'That username is not allowed.'
          : PROBLEM_WORDS[result],
    );
  };

  return (
    <View style={styles.form}>
      <View style={styles.row}>
        <TextField
          accessibilityLabel="Username"
          placeholder="username"
          textContentType="username"
          autoComplete="username-new"
          maxLength={USERNAME_MAX + 1}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          value={typed}
          onChangeText={(text) => {
            setTyped(text);
            setProblem(null);
          }}
          editable={!sending}
          style={styles.grow}
        />
        <Button
          label={current ? 'Change' : 'Save'}
          onPress={() => void submit()}
          loading={sending}
          disabled={!sending && (!name || !!invalid || unchanged)}
        />
      </View>
      {problem || invalid ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {problem ?? invalid}
        </Text>
      ) : (
        <Text variant="caption" color="textMuted">
          3 to 20 letters, digits, _ or . Friends find you by it.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
});
