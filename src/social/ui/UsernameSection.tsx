import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { spacing } from '@/theme';

import { useFriends } from '../friends/store';
import { UsernameForm } from './UsernameForm';

/** In Settings: the username friends know you by, and a way to change it. */
export function UsernameSection() {
  const { account } = useFriends();
  const [editing, setEditing] = useState(false);
  if (account === undefined) return <Text color="textMuted">Loads when you are online.</Text>;
  if (account === null || editing) {
    return <UsernameForm current={account?.username} onDone={() => setEditing(false)} />;
  }
  return (
    <View style={styles.row}>
      <Text style={styles.grow}>@{account.username}</Text>
      <Button label="Change" variant="quiet" accessibilityLabel="Change username" onPress={() => setEditing(true)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
});
