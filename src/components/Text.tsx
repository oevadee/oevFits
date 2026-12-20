import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';

import { type as typeScale, useTheme, type TextVariant } from '@/theme';

// Lets iOS scale each size the way it scales its own text styles.
const ramps = {
  title: 'title1',
  heading: 'title3',
  body: 'body',
  caption: 'footnote',
} as const satisfies Record<TextVariant, NativeTextProps['dynamicTypeRamp']>;

export type TextProps = NativeTextProps & {
  variant?: TextVariant;
  color?: 'text' | 'textMuted' | 'accent' | 'onAccent' | 'danger';
};

export function Text({ variant = 'body', color = 'text', style, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <NativeText
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      dynamicTypeRamp={ramps[variant]}
      {...rest}
      style={[typeScale[variant], { color: color === 'accent' ? colors.accentText : colors[color] }, style]}
    />
  );
}
