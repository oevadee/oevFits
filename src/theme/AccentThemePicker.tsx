import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

import { accentThemeIds, accentThemes } from './colors';
import { minTouch, radius, spacing } from './scales';
import { useTheme } from './ThemeProvider';

const DOT = 36;

/** One swatch per colour theme, each showing its accent for the scheme on screen. */
export function AccentThemePicker() {
  const { accentTheme, setAccentTheme, scheme, colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Colour" style={styles.row}>
        {accentThemeIds.map((id) => {
          const { name } = accentThemes[id];
          const shades = accentThemes[id][scheme];
          const checked = id === accentTheme;
          return (
            <Pressable
              key={id}
              testID={`accent-${id}`}
              accessibilityRole="radio"
              accessibilityLabel={name}
              accessibilityState={{ checked }}
              onPress={() => {
                if (!checked) setAccentTheme(id);
              }}
              style={({ pressed }) => [styles.target, pressed && styles.pressed]}
            >
              <View style={[styles.ring, { borderColor: checked ? colors.accentText : 'transparent' }]}>
                <View style={[styles.dot, { backgroundColor: shades.accent }]}>
                  {checked ? (
                    <Image source="sf:checkmark" tintColor={shades.onAccent} style={styles.check} />
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" color="textMuted">
        {accentThemes[accentTheme].name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  target: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  ring: { padding: 2, borderWidth: 2, borderRadius: radius.full },
  dot: { width: DOT, height: DOT, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  check: { width: 16, height: 16 },
});
