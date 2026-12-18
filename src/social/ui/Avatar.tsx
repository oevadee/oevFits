import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { avatarUrl } from '@/sync';
import { radius, useTheme } from '@/theme';

import type { Person } from '../friends/api';
import { nameOf } from '../friends/names';

/** The profile picture in a circle, or the first letter of the name while there is none. */
export function Avatar({
  person,
  size = 40,
}: {
  person: Pick<Person, 'username' | 'displayName'> & { avatarPath?: string | null };
  size?: number;
}) {
  const { colors } = useTheme();
  const url = person.avatarPath ? avatarUrl(person.avatarPath) : null;
  // A picture that does not load shows the letter, until another picture comes.
  const [failed, setFailed] = useState<string | null>(null);
  const letter = nameOf(person).replace(/^@/, '').slice(0, 1).toUpperCase();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.circle, { width: size, height: size, backgroundColor: colors.surface }]}
    >
      {url && failed !== url ? (
        <Image
          source={url}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
          recyclingKey={url}
          onError={() => setFailed(url)}
        />
      ) : (
        <Text color="textMuted" style={[styles.letter, { fontSize: size * 0.42, lineHeight: size * 0.5 }]}>
          {letter}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { fontWeight: '600' },
});
