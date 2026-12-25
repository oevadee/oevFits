import { Text } from '@/components';

import { useTold } from './told';

export function RatedNote() {
  return useTold() ? (
    <Text variant="caption" color="textMuted" accessibilityRole="alert">
      This shapes your next outfits.
    </Text>
  ) : null;
}
