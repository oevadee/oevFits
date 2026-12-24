import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import { loadHistory } from './load';
import { tasteLines, type TasteLine } from './summary';

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; lines: TasteLine[] };

/** Settings > Your taste: what the taste model learned, and how well it would have picked. */
export function TasteSection() {
  const { colors } = useTheme();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadHistory()
      .then(async (history) => {
        // Let the screen draw first: the replay refits the model for every day.
        await new Promise((resolve) => setTimeout(resolve, 0));
        return { kind: 'ready' as const, lines: tasteLines(history) };
      })
      .then(
        (next) => active && setState(next),
        (error: unknown) => {
          console.error('Could not read your taste', error);
          if (active) setState({ kind: 'failed' });
        },
      );
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = () => {
    setState({ kind: 'loading' });
    setAttempt((count) => count + 1);
  };

  if (state.kind === 'loading') return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Reading your taste" />;
  if (state.kind === 'failed') {
    return (
      <>
        <Text color="danger">Your taste could not be read.</Text>
        <Button label="Try again" accessibilityLabel="Read your taste again" variant="secondary" onPress={retry} />
      </>
    );
  }
  return (
    <View style={styles.rows}>
      {state.lines.map(({ text, muted }) => <Text key={text} color={muted ? 'textMuted' : 'text'}>{text}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: spacing.sm },
});
