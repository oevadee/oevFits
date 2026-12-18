import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import { examplesOf } from './examples';
import { loadHistory } from './load';
import { habitsOf, train } from './model';
import { replay, type Replay } from './replay';

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; answers: number; likes: string[]; dislikes: string[]; check: Replay };

/** Below this, there is too little to say anything. */
const MIN_ANSWERS = 5;
const MIN_REPLAY_DAYS = 3;

/** Settings > Your taste: what the taste model learned, and how well it would have picked. */
export function TasteSection() {
  const { colors } = useTheme();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    loadHistory()
      .then(async (history) => {
        // Let the screen draw first: the replay refits the model for every day.
        await new Promise((resolve) => setTimeout(resolve, 0));
        const model = train(examplesOf(history));
        return { kind: 'ready' as const, answers: model.answers, ...habitsOf(model), check: replay(history) };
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
  }, []);

  if (state.kind === 'loading') return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Reading your taste" />;
  if (state.kind === 'failed') return <Text color="danger">Your taste could not be read.</Text>;
  const { answers, likes, dislikes, check } = state;
  if (answers < MIN_ANSWERS) {
    return (
      <Text color="textMuted">
        oevFits learns your style from what you wear, rate and turn down. It needs a few more days before it has
        something to say.
      </Text>
    );
  }
  return (
    <View style={styles.rows}>
      <Text color="textMuted">Learned from {answers} outfits you wore, rated or turned down.</Text>
      {likes.length > 0 && <Text>You tend to like {list(likes)}.</Text>}
      {dislikes.length > 0 && <Text>You tend to skip {list(dislikes)}.</Text>}
      {check.days >= MIN_REPLAY_DAYS && (
        <Text color="textMuted">
          Replaying your history, what you wore was in the top three on {check.after} of {check.days} days with your
          taste, and on {check.before} without it.
        </Text>
      )}
    </View>
  );
}

const list = (items: string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

const styles = StyleSheet.create({
  rows: { gap: spacing.sm },
});
