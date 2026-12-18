import { StyleSheet } from 'react-native';

import { minTouch, spacing } from '@/theme';

import { ThemedInput, type ThemedInputProps } from './ThemedInput';

export type TextFieldProps = ThemedInputProps;

/** A plain text box on the surface colour. No autocorrect: it is mostly for names and handles. */
export function TextField({ style, ...props }: TextFieldProps) {
  return (
    <ThemedInput
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      accessibilityState={{ disabled: props.editable === false }}
      {...props}
      style={[styles.input, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: { minHeight: minTouch, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
});
