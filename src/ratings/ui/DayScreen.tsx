import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { OutfitTile } from '@/outfits/today/OutfitTile';
import { cardDate, cardWeather, useShareOutfit } from '@/share';
import { ShareWithFriends } from '@/social/ui/ShareWithFriends';
import { useWornDay } from '@/ratings/storage';
import { spacing, useTheme } from '@/theme';
import { describeFeels, describeRain } from '@/weather';
import { useCalendarDate } from '@/weather/date';

import type { Rating, WornDay } from '../types';
import { dateInWords, isDate } from './dates';
import { RatedNote } from './RatedNote';
import { useGarmentsOf } from './useGarmentsOf';
import { SCALES, warmthLabel } from './words';

export function DayScreen() {
  const params = useLocalSearchParams<{ date: string }>();
  const date = isDate(params.date) ? params.date : '';
  const { day, loading, error, retry } = useWornDay(date);
  const { colors } = useTheme();
  const today = useCalendarDate();
  return (
    <>
      <Stack.Screen options={{ title: date ? dateInWords(date, today) : '' }} />
      <Screen scroll style={styles.content}>
        {day ? (
          <Day day={day} title={dateInWords(date, today)} today={today} />
        ) : loading ? (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading" style={styles.fill} />
        ) : error ? (
          <EmptyState title="This day could not be loaded" action={{ label: 'Try again', onPress: retry }} />
        ) : (
          <EmptyState title="No outfit on this day" body="It may have been changed since." />
        )}
      </Screen>
    </>
  );
}

function Day({ day, title, today }: { day: WornDay; title: string; today: string }) {
  const router = useRouter();
  const { width: screen } = useWindowDimensions();
  const { garmentsOf, status, retry } = useGarmentsOf();
  const garments = garmentsOf(day);
  const width = screen - 2 * spacing.md;
  const { weather, rating, date } = day;
  const sharing = useShareOutfit();
  const share = () =>
    sharing.share({ garments, date: cardDate(date, today), weather: cardWeather(weather), title });
  return (
    <>
      {garments.length > 0 ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="square.and.arrow.up"
            accessibilityLabel="Share as picture"
            accessibilityHint="Makes a picture of this outfit for Instagram Stories or Messages"
            disabled={sharing.sharing}
            onPress={share}
          />
        </Stack.Toolbar>
      ) : null}
      {sharing.card}
      {status === 'failed' ? (
        <>
          <Text color="textMuted">Your clothes could not be loaded.</Text>
          <Button label="Try again" variant="secondary" onPress={retry} />
        </>
      ) : garments.length > 0 || status === 'loading' ? (
        <OutfitTile
          garments={garments}
          width={width}
          height={Math.round(width * 1.15)}
          title={title}
          onOpen={({ id }) => router.navigate({ pathname: '/garment/[id]', params: { id } })}
        />
      ) : (
        <Text color="textMuted">The clothes you wore were deleted from your wardrobe since.</Text>
      )}
      {weather ? <Text color="textMuted">{`${describeFeels(weather)} \u00B7 ${describeRain(weather)}`}</Text> : null}
      {rating ? <RatingDetails rating={rating} /> : <Text color="textMuted">Not rated</Text>}
      <RatedNote />
      <Button
        label={rating ? 'Edit rating' : 'Rate it'}
        variant={rating ? 'secondary' : 'primary'}
        onPress={() => router.navigate({ pathname: '/rate/[date]', params: { date } })}
      />
      <ShareWithFriends date={date} garments={garments} weather={weather} />
    </>
  );
}

function RatingDetails({ rating }: { rating: Rating }) {
  return (
    <View style={styles.rating}>
      {SCALES.map(({ key, label, words }) => (
        <Row key={key} label={label} value={words[rating[key]]} score={rating[key]} />
      ))}
      <Row label="Warmth" value={warmthLabel(rating.warmth)} />
      {rating.note ? <Text style={styles.note}>{rating.note}</Text> : null}
    </View>
  );
}

function Row({ label, value, score }: { label: string; value: string; score?: number }) {
  const spoken = score ? `${label}: ${score} of 5, ${value}` : `${label}: ${value}`;
  return (
    <View accessible accessibilityLabel={spoken} style={styles.row}>
      <Text color="textMuted">{label}</Text>
      <Text style={styles.value}>{score ? `${value} \u00B7 ${score}` : value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  fill: { flex: 1 },
  rating: { gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  value: { flexShrink: 1, textAlign: 'right' },
  note: { marginTop: spacing.xs },
});
