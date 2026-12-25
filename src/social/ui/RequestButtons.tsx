import { StyleSheet, View } from 'react-native';

import { Button } from '@/components';
import { spacing } from '@/theme';

type Props = { name: string; busy: boolean; onAccept: () => void; onDecline: () => void };

/** The answers to a friend request, below its row: next to it they would leave no room for the name. */
export function RequestButtons({ name, busy, onAccept, onDecline }: Props) {
  return (
    <View style={styles.buttons}>
      <Button label="Accept" variant="soft" accessibilityLabel={`Accept ${name}`} onPress={onAccept} loading={busy} style={styles.button} />
      <Button label="Decline" variant="quiet" accessibilityLabel={`Decline ${name}`} onPress={onDecline} disabled={busy} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
  button: { flexGrow: 1, flexShrink: 1 },
});
