import { StyleSheet, TextInput, type TextInputInstance, type TextInputProps } from 'react-native';

import { radius, type, useTheme } from '@/theme';

export type ThemedInputProps = TextInputProps & { ref?: React.Ref<TextInputInstance> };

/**
 * A text box in the theme's colours, keyboard and caret. It sets no padding or size: pass those in `style`.
 * `TextField` is the ready-made one for names and handles.
 */
export function ThemedInput({ style, ...props }: ThemedInputProps) {
  const { colors, scheme } = useTheme();
  return (
    <TextInput
      keyboardAppearance={scheme}
      selectionColor={colors.accentText}
      placeholderTextColor={colors.textMuted}
      {...props}
      style={[styles.input, { color: colors.text, backgroundColor: colors.surface }, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: { borderRadius: radius.md, fontSize: type.body.fontSize },
});
