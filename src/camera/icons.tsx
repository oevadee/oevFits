import Svg, { Path } from 'react-native-svg';

// 24 x 24, drawn for this app.
const PATHS = {
  close: 'M 6 6 L 18 18 M 18 6 L 6 18',
  torch: 'M 13 3 L 6 13.5 L 11.5 13.5 L 10.5 21 L 18 10 L 12.5 10 Z',
  library:
    'M 6 4.5 L 18 4.5 C 19.1 4.5 20 5.4 20 6.5 L 20 17.5 C 20 18.6 19.1 19.5 18 19.5 L 6 19.5 C 4.9 19.5 4 18.6 4 17.5 L 4 6.5 C 4 5.4 4.9 4.5 6 4.5 Z M 4.5 17 L 9.5 11.5 L 13 15.5 L 15.5 13 L 19.5 17 M 15.5 8.5 L 15.6 8.5',
  guide: 'M 9 4 C 10 6.5 14 6.5 15 4 L 21 8 L 18.5 11.5 L 17 10.5 L 17 20 L 7 20 L 7 10.5 L 5.5 11.5 L 3 8 Z',
} as const;

type Props = { name: keyof typeof PATHS; color: string };

export function Icon({ name, color }: Props) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false} accessibilityElementsHidden>
      <Path
        d={PATHS[name]}
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
