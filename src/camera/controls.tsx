import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { minTouch, palettes, radius, spacing, type } from '@/theme';

import { Icon } from './icons';

// The shared components follow the theme. These are always dark.
const colors = palettes.dark;

type CameraTextProps = {
  children: string;
  variant?: 'heading' | 'body' | 'caption';
  muted?: boolean;
  style?: StyleProp<TextStyle>;
};

export function CameraText({ children, variant = 'body', muted = false, style }: CameraTextProps) {
  return (
    <Text
      accessibilityRole={variant === 'heading' ? 'header' : undefined}
      // The largest text sizes would push the preview off the screen.
      maxFontSizeMultiplier={1.4}
      style={[type[variant], { color: muted ? colors.textMuted : colors.text }, style]}
    >
      {children}
    </Text>
  );
}

type RoundButtonProps = {
  icon: ComponentProps<typeof Icon>['name'];
  label: string;
  hint?: string;
  onPress: () => void;
  /** Makes it a switch. */
  checked?: boolean;
  disabled?: boolean;
  /** Also shows the label below the icon. */
  caption?: boolean;
};

export function RoundButton({ icon, label, hint, onPress, checked, disabled = false, caption = false }: RoundButtonProps) {
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.control,
        caption && styles.withCaption,
        { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.circle, checked && styles.circleOn]}>
        <Icon name={icon} color={checked ? colors.onAccent : colors.text} />
      </View>
      {caption ? (
        <CameraText variant="caption" muted>
          {label}
        </CameraText>
      ) : null}
    </Pressable>
  );
}

type CameraMessageProps = { title: string; body: string; action?: { label: string; onPress: () => void } };

export function CameraMessage({ title, body, action }: CameraMessageProps) {
  return (
    <View style={styles.message}>
      <CameraText variant="heading" style={styles.centred}>
        {title}
      </CameraText>
      <CameraText muted style={styles.centred}>
        {body}
      </CameraText>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.7 : 1 }]}
        >
          <CameraText style={styles.actionLabel}>{action.label}</CameraText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  control: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  withCaption: { minWidth: 64, gap: spacing.xs },
  circle: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOn: { backgroundColor: colors.accent },
  message: { paddingHorizontal: spacing.xl, gap: spacing.sm, alignItems: 'center' },
  centred: { textAlign: 'center' },
  action: {
    minHeight: minTouch,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { color: colors.onAccent, fontWeight: '600' },
});
