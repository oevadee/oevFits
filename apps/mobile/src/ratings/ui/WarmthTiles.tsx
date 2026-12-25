import type { WarmthFelt } from '@oevfits/core/ratings/types';
import { WARMTH } from '@oevfits/core/ratings/ui/words';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';


const SYMBOL: Record<WarmthFelt, string> = { cold: 'snowflake', right: 'checkmark', hot: 'flame' };

type Props = { value: WarmthFelt | null; disabled: boolean; onChange: (value: WarmthFelt) => void };

/** Three big tiles with an icon each: too cold, just right, too hot. */
export function WarmthTiles({ value, disabled, onChange }: Props) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Warmth" style={styles.row}>
      {WARMTH.map((option) => {
        const checked = option.value === value;
        const tint = checked ? colors.onAccent : colors.text;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => {
              if (checked) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(option.value);
            }}
            style={({ pressed }) => [
              styles.tile,
              {
                backgroundColor: checked ? colors.accent : colors.surface,
                borderColor: checked ? colors.accent : colors.line,
                opacity: disabled ? 0.4 : pressed && !checked ? 0.7 : 1,
              },
            ]}
          >
            <Image source={`sf:${SYMBOL[option.value]}`} tintColor={tint} style={styles.icon} />
            <Text color={checked ? 'onAccent' : 'text'} maxFontSizeMultiplier={1.6} style={styles.label}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    minHeight: minTouch * 2,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  icon: { width: 24, height: 24 },
  label: { fontWeight: '700', textAlign: 'center' },
});
