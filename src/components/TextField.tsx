import { StyleSheet, TextInput, type TextInputInstance, type TextInputProps } from 'react-native';

import { minTouch, radius, spacing, type, useTheme } from '@/theme';

export type TextFieldProps = TextInputProps & { ref?: React.Ref<TextInputInstance> };

/** A plain text box on the surface colour. No autocorrect: it is mostly for names and handles. */
export function TextField({ style, ...props }: TextFieldProps) {
  const { colors, scheme } = useTheme();
  return (
    <TextInput
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      keyboardAppearance={scheme}
      selectionColor={colors.accent}
      placeholderTextColor={colors.textMuted}
      accessibilityState={{ disabled: props.editable === false }}
      {...props}
      style={[styles.input, { color: colors.text, backgroundColor: colors.surface }, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: minTouch,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    fontSize: type.body.fontSize,
  },
});
