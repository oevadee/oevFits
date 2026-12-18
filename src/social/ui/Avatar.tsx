import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { radius, useTheme } from '@/theme';

import type { Person } from '../friends/api';
import { nameOf } from '../friends/names';

/** The first letter of the name in a circle. There are no profile pictures. */
export function Avatar({ person, size = 40 }: { person: Pick<Person, 'username' | 'displayName'>; size?: number }) {
  const { colors } = useTheme();
  const letter = nameOf(person).replace(/^@/, '').slice(0, 1).toUpperCase();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.circle, { width: size, height: size, backgroundColor: colors.surface }]}
    >
      <Text color="textMuted" style={[styles.letter, { fontSize: size * 0.42, lineHeight: size * 0.5 }]}>
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '600' },
});
