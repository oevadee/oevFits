import { tasteLines, type TasteLine } from '@oevfits/core/taste/summary';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ErrorText, Loading, Text } from '@/components';
import { spacing } from '@/theme';

import { loadHistory } from './load';

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; lines: TasteLine[] };

/** Settings > Your taste: what the taste model learned, and how well it would have picked. */
export function TasteSection() {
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

  if (state.kind === 'loading') return <Loading label="Reading your taste…" />;
  if (state.kind === 'failed') {
    return (
      <>
        <ErrorText>Your taste could not be read.</ErrorText>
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
