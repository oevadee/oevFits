import { Alert } from 'react-native';

/** Asks before unsaved work is thrown away. `keepLabel` names the button that cancels. */
export function confirmDiscard(
  title: string, message: string, onDiscard: () => void, keepLabel = 'Keep it',
): void {
  Alert.alert(title, message, [
    { text: keepLabel, style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ]);
}
