import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components';
import { spacing } from '@/theme';
import type { Garment } from '@/wardrobe/types';
import { describeFeels, describeRain } from '@/weather';
import { useCalendarDate } from '@/weather/date';

import type { WornDay } from '../types';
import { dateInWords } from './dates';
import { OutfitPreview } from './OutfitPreview';

/** Which outfit is being rated: small, so that the questions fit below it. */
export function DaySummary({ day, garments }: { day: WornDay; garments: readonly Garment[] }) {
  const today = useCalendarDate();
  const { height, fontScale } = useWindowDimensions();
  // Large text needs the width. On a small phone, every question then fits without scrolling.
  const size = fontScale > 1.6 || height < 700 ? 72 : 112;
  return (
    <View style={styles.row}>
      <OutfitPreview garments={garments} width={size} height={size} />
      <View style={styles.words}>
        <Text variant="heading">{dateInWords(day.date, today)}</Text>
        {day.weather ? (
          <Text color="textMuted">{`${describeFeels(day.weather)} \u00B7 ${describeRain(day.weather)}`}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
});
