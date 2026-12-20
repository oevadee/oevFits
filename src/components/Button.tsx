import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { minTouch, radius, spacing, useTheme } from '@/theme';

import { Text } from './Text';

/** `soft` is a tinted fill in the theme colour, for a second action that should still stand out. */
export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'quiet' | 'danger';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** An SF Symbol before the label, such as 'checkmark'. */
  icon?: string;
  /** A tall, round pill for the one main action of a screen. */
  large?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Only when `label` alone is unclear out of context. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const textColor = {
  primary: 'onAccent',
  secondary: 'text',
  soft: 'accent',
  quiet: 'accent',
  danger: 'danger',
} as const;

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  large = false,
  loading = false,
  disabled = false,
  accessibilityLabel = label,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const backgroundColor = {
    primary: colors.accent,
    secondary: colors.surface,
    soft: colors.accentSoft,
    quiet: 'transparent',
    danger: colors.surface,
  }[variant];

  const press = () => {
    if (variant === 'primary') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={press}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        large && styles.large,
        { backgroundColor, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        style,
      ]}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? (
          <Image
            source={`sf:${icon}`}
            tintColor={colors[textColor[variant] === 'accent' ? 'accentText' : textColor[variant]]}
            style={large ? styles.largeIcon : styles.icon}
          />
        ) : null}
        <Text color={textColor[variant]} style={[styles.label, large && styles.largeLabel]}>
          {label}
        </Text>
      </View>
      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator color={colors[textColor[variant] === 'accent' ? 'accentText' : textColor[variant]]} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { minHeight: 60, paddingHorizontal: spacing.lg, borderRadius: radius.full },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  label: { fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  largeLabel: { fontSize: 18, fontWeight: '800' },
  icon: { width: 18, height: 18 },
  largeIcon: { width: 22, height: 22 },
  // Keeps its space, so the button does not change size while loading.
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
