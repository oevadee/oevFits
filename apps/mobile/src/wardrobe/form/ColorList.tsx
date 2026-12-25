import { makeMain } from '@oevfits/core/wardrobe/form/details';
import { colorName } from '@oevfits/core/wardrobe/form/labels';
import type { GarmentColor } from '@oevfits/core/wardrobe/types';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';


type Props = {
  colors: GarmentColor[];
  onChange: (colors: GarmentColor[]) => void;
  /** Present when the colours were changed and can be put back. */
  onReset?: () => void;
  disabled?: boolean;
};

export function ColorList({ colors, onChange, onReset, disabled }: Props) {
  const theme = useTheme();
  return (
    <View>
      {colors.length === 0 ? <Text color="textMuted">No colours</Text> : null}
      {colors.map((color, index) => {
        const name = colorName(color.hex);
        return (
          <View key={`${color.hex}-${index}`} style={styles.row}>
            <View
              style={[styles.swatch, { backgroundColor: color.hex, borderColor: theme.colors.textMuted }]}
            />
            <Text style={styles.name}>{name}</Text>
            {index === 0 ? (
              <Text variant="caption" color="textMuted" style={styles.main}>
                Main
              </Text>
            ) : (
              <Button
                label="Make main"
                variant="quiet"
                accessibilityLabel={`Make ${name} the main colour`}
                onPress={() => onChange(makeMain(colors, index))}
                disabled={disabled}
              />
            )}
            <Button
              label="Remove"
              variant="quiet"
              accessibilityLabel={`Remove ${name}`}
              onPress={() => onChange(colors.filter((_, other) => other !== index))}
              disabled={disabled}
            />
          </View>
        );
      })}
      {onReset ? (
        <Button
          label="Undo colour changes" variant="quiet" onPress={onReset} disabled={disabled} style={styles.reset}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: minTouch },
  swatch: { width: 28, height: 28, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth },
  name: { flex: 1, marginLeft: spacing.md },
  main: { paddingHorizontal: spacing.md },
  reset: { alignSelf: 'flex-start', paddingHorizontal: 0 },
});
