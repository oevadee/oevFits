import type { WornDay } from '@oevfits/core/ratings/types';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, Text } from '@/components';
import { spacing } from '@/theme';
import { describeFeels, describeRain } from '@/weather';
import { useCalendarDate } from '@/weather/date';

import { dateInWords } from './dates';
import { OutfitPreview } from './OutfitPreview';
import { useGarmentsOf } from './useGarmentsOf';

/** Which outfit is being rated: small, so that the questions fit below it. */
export function DaySummary({ day }: { day: WornDay }) {
  const { garmentsOf, status, retry } = useGarmentsOf();
  const today = useCalendarDate();
  const { height, fontScale } = useWindowDimensions();
  // Large text needs the width. On a small phone, every question then fits without scrolling.
  const size = fontScale > 1.6 || height < 700 ? 72 : 112;
  return (
    <View style={styles.row}>
      <OutfitPreview
        garments={garmentsOf(day)}
        width={size}
        height={size}
        label={status === 'ready' ? undefined : 'Your outfit, not loaded'}
      />
      <View style={styles.words}>
        <Text variant="heading">{dateInWords(day.date, today)}</Text>
        {day.weather ? (
          <Text color="textMuted">{`${describeFeels(day.weather)} \u00B7 ${describeRain(day.weather)}`}</Text>
        ) : null}
        {status === 'failed' ? (
          <Text variant="caption" color="textMuted">
            Your clothes could not be loaded. You can still rate them.
          </Text>
        ) : null}
      </View>
      {status === 'failed' ? <Button label="Try again" variant="quiet" onPress={retry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, gap: spacing.xs },
});
