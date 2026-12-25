import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components';
import { useTheme } from '@/theme';

import { scoreText } from './month';

const SIZE = 46;
const STROKE = 5;
const R = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * R;

/** A score out of 5 as a ring that fills up, with the number inside. VoiceOver hears it from the row. */
export function ScoreRing({ score }: { score: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.box}>
      <Svg width={SIZE} height={SIZE} style={styles.turned}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.line} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          stroke={colors.accentText}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${(score / 5) * LENGTH} ${LENGTH}`}
          fill="none"
        />
      </Svg>
      <View style={styles.middle}>
        <Text variant="caption" style={styles.number} maxFontSizeMultiplier={1.3}>
          {scoreText(score)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: SIZE, height: SIZE },
  turned: { transform: [{ rotate: '-90deg' }] },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  number: { fontWeight: '800' },
});
