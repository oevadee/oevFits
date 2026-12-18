import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { spacing } from '@/theme';

import type { Person } from '../friends/api';
import { nameOf } from '../friends/names';
import { Avatar } from './Avatar';

/** A person with their name and username, and buttons at the end. */
export function PersonRow({ person, note, children }: { person: Person; note?: string; children?: ReactNode }) {
  const name = nameOf(person);
  const handle = `@${person.username}`;
  return (
    <View style={styles.row}>
      <Avatar person={person} />
      <View style={styles.names} accessible accessibilityLabel={[name, name === handle ? '' : handle, note ?? ''].filter(Boolean).join(', ')}>
        <Text numberOfLines={1} style={styles.name}>
          {name}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {[name === handle ? '' : handle, note ?? ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  names: { flex: 1 },
  name: { fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
