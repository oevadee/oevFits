import { StyleSheet, Switch, View } from 'react-native';

import { Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import { setOccasionsEnabled, useOccasionsEnabled } from './occasions';

/** Settings > Occasions. */
export function OccasionsSection() {
  const { colors } = useTheme();
  const on = useOccasionsEnabled();
  return (
    <View style={styles.row}>
      <Text color="textMuted" style={styles.words}>
        Tag clothes for work, sport, going out and more, then pick today&apos;s occasion above the outfits.
      </Text>
      <Switch
        accessibilityLabel="Occasions"
        value={on}
        onValueChange={(next) => setOccasionsEnabled(next)}
        trackColor={{ true: colors.accent, false: colors.line }}
        ios_backgroundColor={colors.line}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1 },
});
