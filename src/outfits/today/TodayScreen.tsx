import { useRouter } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';

import { Button, Confetti, EmptyState, Glass, Screen, Text } from '@/components';
import { OCCASION_LABELS } from '@/profile/occasions';
import { useEnabledCategories } from '@/profile/useCategories';
import { getWornDay, useUnrated, useWornDay } from '@/ratings/storage';
import { RatedNote } from '@/ratings/ui/RatedNote';
import { useRatingTime } from '@/ratings/ui/ratingTime';
import { skipRating, useSkippedDate } from '@/ratings/ui/skipped';
import { ratingParts, spokenRating } from '@/ratings/ui/words';
import { cardDate, cardWeather, useShareOutfit } from '@/share';
import { ShareWithFriends } from '@/social/ui/ShareWithFriends';
import { useTold } from '@/ratings/ui/told';
import { YesterdayCard } from '@/ratings/ui/YesterdayCard';
import { radius, spacing, useTheme } from '@/theme';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { RatingInput } from '@/ratings/types';
import type { Category, Garment, Occasion } from '@/wardrobe/types';
import { refreshWeather } from '@/weather';
import { ManualPicker } from '@/weather/ManualPicker';

import { LockedBar } from '../lock/LockedBar';
import { useLocks } from '../lock/store';
import { toggleLock } from '../lock/words';
import type { DayOutfit, SuggestProblem } from '../types';
import { setOccasion } from './occasion';
import { OccasionBar } from './OccasionBar';
import { OutfitPager } from './OutfitPager';
import { OutfitTile } from './OutfitTile';
import { reason } from './reason';
import { useToday } from './useToday';
import { WeatherLine } from './WeatherLine';
import { WhyLine } from './WhyLine';

/** Header and tab bar. */
const BARS = 44 + 49;
/** The weather and occasion row, sentence and buttons, at the default text size. */
const AROUND_TILE = 250;
/** The question about yesterday, with the gap below it. */
const CARD = 60;
/** One small line, with its gap. */
const NOTE = 26;
/** The locked in chips, with a line above them. */
const LOCKED_BAR = 80;
const MIN_TILE = 200;

const TURNED_DOWN = 'You said "Not for me" to the other outfits.';

/** Leaves room for the buttons, also on a small phone and with larger text. */
function tileHeightFor(width: number, height: number, fontScale: number, extra: number): number {
  const { top, bottom } = initialWindowMetrics?.insets ?? { top: 47, bottom: 34 };
  const room = height - top - bottom - BARS - (AROUND_TILE + extra) * Math.max(1, fontScale);
  return Math.round(Math.min(width * 1.3, Math.max(MIN_TILE, room)));
}

export function TodayScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const today = useToday();
  const { plan, weather, garments } = today;

  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);
  const locks = useLocks();
  const locked = useMemo(() => new Set(locks.map(({ id }) => id)), [locks]);
  const [lockNote, setLockNote] = useState<string | null>(null);
  const lock = (garment: Garment) => setLockNote(toggleLock(garment, locks, byId));
  const pickLock = () => {
    setLockNote(null);
    router.navigate('/lock');
  };
  const garmentsOf = (outfit: DayOutfit) => outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []);

  // Its day is yesterday, or today when only that one is left. Today has its own button.
  const unrated = useUnrated(today.date).day;
  const skipped = useSkippedDate();
  const yesterday = unrated && unrated.date < today.date && unrated.date !== skipped ? unrated.date : null;
  const rating = useWornDay(today.date).day?.rating ?? null;
  const ratingTime = useRatingTime(today.date);
  const rate = (date: string) => router.navigate({ pathname: '/rate/[date]', params: { date } });

  const told = useTold();
  const sharing = useShareOutfit();

  const checking = useRef(false);
  /**
   * A rating belongs to what was worn, so it goes when something else is chosen. Asks first, also
   * when the outfit itself is out of sight because one of its garments was deleted.
   */
  const replace = async (title: string, confirm: string, action: () => unknown) => {
    if (checking.current) return;
    checking.current = true;
    try {
      // What is on screen may still be loading.
      const worn = await getWornDay(today.date);
      if (!worn?.rating) return void action();
      Alert.alert(title, 'You rated what you wore today. That rating will be removed.', [
        { text: 'Keep it', style: 'cancel' },
        { text: confirm, style: 'destructive', onPress: () => void action() },
      ]);
    } catch (error) {
      console.error('Could not check the rating', error);
      Alert.alert('Could not change the outfit', 'Please try again.');
    } finally {
      checking.current = false;
    }
  };
  const change = () => void replace('Change today\u2019s outfit?', 'Change', today.change);
  const [burst, setBurst] = useState(0);
  const wear = (outfit: DayOutfit) =>
    void replace('Wear this one instead?', 'Wear this', async () => {
      // Not true when it was not saved, or another change was still running.
      if ((await today.wear(outfit)) !== true) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setBurst((count) => count + 1);
    });

  const tileWidth = width - 2 * spacing.md;
  const lockRoom = locks.length > 0 ? LOCKED_BAR : NOTE + 18;
  const tileHeight = tileHeightFor(tileWidth, height, fontScale, (yesterday ? CARD : told ? NOTE : 0) + lockRoom);
  // Outfits made for other weather may be wrong for this one, so then say nothing about it.
  const sentenceOf = (outfit: DayOutfit, position: number) =>
    weather && plan && !today.outdated
      ? reason({
          plan: outfit, garments: garmentsOf(outfit), weather, history: plan.history,
          tooLight: today.tooLight, warmthOffset: plan.basis?.warmthOffset ?? 0, position, liked: plan.why[outfit.id],
        })
      : null;

  const openWeather = () => router.navigate('/weather');
  const open = (garment: Garment) => router.navigate({ pathname: '/garment/[id]', params: { id: garment.id } });
  const add = (category?: Category) => router.navigate({ pathname: '/add', params: category ? { category } : {} });

  // The weather sits in the occasion row, so both fit on one line above the outfits.
  const showWeather = garments.length > 0 && !!(weather || plan?.chosen || plan?.outfits.length);
  const weatherPill = showWeather ? (
    <WeatherLine weather={weather} place={today.place} failed={today.weatherFailed} onPress={openWeather} />
  ) : null;
  const occasionBar = <OccasionBar date={today.date} occasion={today.occasion} lead={weatherPill} />;

  const content = (): ReactNode => {
    if (today.failed) {
      return (
        <EmptyState
          title="Something went wrong"
          body="Your outfits could not be loaded or saved."
          action={{ label: 'Try again', onPress: today.retry }}
        />
      );
    }
    if (today.loading || !plan) {
      return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Choosing outfits" style={styles.fill} />;
    }
    if (garments.length === 0) {
      return (
        <EmptyState
          title="No clothes yet"
          body="Photograph a top, a bottom and shoes, or a dress and shoes, and your first outfit appears here."
          action={{ label: 'Add garment', onPress: () => add() }}
        />
      );
    }
    if (plan.chosen) {
      const { chosen } = plan;
      const sentence = sentenceOf(chosen, 0);
      const worn = garmentsOf(chosen);
      return (
        <>
          <OccasionBar date={today.date} occasion={today.occasion} lead={weatherPill} showOccasions={false} />
          <View style={styles.padded}>
            <OutfitTile garments={worn} width={tileWidth} height={tileHeight} title={'Today\u2019s outfit'} onOpen={open}>
              <Glass accent style={styles.wearing}>
                <Image source="sf:checkmark" tintColor={colors.onAccent} style={styles.wearingIcon} />
                <Text variant="caption" color="onAccent" style={styles.bold}>
                  Wearing today
                </Text>
              </Glass>
            </OutfitTile>
            {sentence ? <WhyLine>{sentence}</WhyLine> : null}
            <RateCard
              rating={rating}
              open={ratingTime}
              disabled={today.busy}
              onRate={() => rate(today.date)}
            />
            <View style={styles.row}>
              <Button
                label="Story"
                icon="square.and.arrow.up"
                variant="secondary"
                accessibilityLabel="Share as picture"
                accessibilityHint="Makes a picture of this outfit for Instagram Stories or Messages"
                loading={sharing.sharing}
                disabled={worn.length === 0}
                onPress={() =>
                  sharing.share({
                    garments: worn,
                    date: cardDate(today.date, today.date),
                    weather: cardWeather(weather),
                    title: 'Today\u2019s outfit',
                  })
                }
                style={styles.pill}
              />
              <Button
                label="Change"
                icon="shuffle"
                variant="secondary"
                disabled={today.busy}
                onPress={change}
                style={styles.pill}
              />
            </View>
            <ShareWithFriends date={today.date} garments={worn} weather={weather} />
          </View>
        </>
      );
    }
    if (plan.outfits.length > 0) {
      return (
        <>
          {occasionBar}
          {today.outdated ? (
            <View style={styles.padded}>
              <Text color="textMuted">The weather is different from when these were chosen.</Text>
              <Button
                label="Update outfits"
                variant="secondary"
                disabled={today.busy}
                onPress={() => void today.startAgain()}
              />
            </View>
          ) : null}
          <LockedBar locks={locks} byId={byId} weather={weather} onPick={pickLock} />
          {lockNote ? <Note>{lockNote}</Note> : null}
          <OutfitPager
            outfits={plan.outfits}
            garmentsOf={garmentsOf}
            sentenceOf={sentenceOf}
            width={width}
            tileHeight={tileHeight}
            busy={today.busy}
            onOpen={open}
            locked={locked}
            onLock={lock}
            onWear={wear}
            onReject={(outfit) => void today.reject(outfit)}
            onMore={async () => (await today.showOthers())?.addedIds ?? null}
          />
          {plan.problem?.kind === 'rejected' ? (
            <View style={styles.padded}>
              <Text color="textMuted">{TURNED_DOWN}</Text>
              <Button
                label="Bring them back"
                variant="secondary"
                disabled={today.busy}
                onPress={() => void today.bringBack()}
              />
            </View>
          ) : plan.problem ? (
            <Note>
              {plan.outfits.length === 1 ? 'Only one outfit fits' : `Only ${plan.outfits.length} outfits fit`} today.
              More clothes give more to choose from.
            </Note>
          ) : null}
        </>
      );
    }
    if (!weather) {
      if (today.weatherLoading) {
        return <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading the weather" style={styles.fill} />;
      }
      return <AskWeather hasPlace={today.place !== null} onPlace={openWeather} />;
    }
    if (plan.problem?.kind === 'missing') {
      return (
        <>
          {occasionBar}
          <Missing needs={plan.problem.needs} garments={garments} onAdd={add} occasion={today.occasion} date={today.date} />
        </>
      );
    }
    // Whatever is locked in may be why nothing is left, so it can be unlocked from here.
    const lockedBar = locks.length > 0 ? <LockedBar locks={locks} byId={byId} weather={weather} onPick={pickLock} /> : null;
    if (plan.problem?.kind === 'rejected') {
      return (
        <>
          {occasionBar}
          {lockedBar}
          <EmptyState
            title="Nothing left for today"
            body={TURNED_DOWN}
            action={{ label: 'Bring them back', onPress: () => void today.bringBack() }}
          />
        </>
      );
    }
    return (
      <>
        {occasionBar}
        {lockedBar}
        <EmptyState
          title="Nothing new for today"
          body={
            lockedBar
              ? 'You have seen every combination with your locked clothes. Unlock one to see more.'
              : 'You have seen every combination that fits the weather. More clothes give more to choose from.'
          }
          action={{ label: 'Add garment', onPress: () => add() }}
        />
      </>
    );
  };

  return (
    <>
    <Screen scroll padded={false} style={styles.screen}>
      {yesterday && !today.loading ? (
        <View style={styles.weather}>
          <YesterdayCard onRate={() => rate(yesterday)} onSkip={() => skipRating(yesterday)} />
        </View>
      ) : told ? (
        <View style={styles.weather}>
          <RatedNote />
        </View>
      ) : null}
      {content()}
    </Screen>
    <Confetti burst={burst} />
    {sharing.card}
    </>
  );
}

/** How the day went: a nudge before the evening, the button once it is time, the scores after. */
function RateCard({ rating, open, disabled, onRate }: {
  rating: RatingInput | null;
  open: boolean;
  disabled: boolean;
  onRate: () => void;
}) {
  const { colors } = useTheme();
  const title = rating ? 'Your rating' : 'How did it go?';
  const body = rating
    ? ratingParts(rating).join(' \u00B7 ')
    : open
      ? 'Tell the app, and tomorrow gets better.'
      : 'Rate it this evening, once you have worn it.';
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
        <Image source={rating ? 'sf:star.fill' : 'sf:bell'} tintColor={colors.accentText} style={styles.badgeIcon} />
      </View>
      <View style={styles.grow}>
        <Text style={styles.bold}>{title}</Text>
        <Text
          variant="caption"
          color="textMuted"
          accessibilityLabel={rating ? `Your rating: ${spokenRating(rating)}` : undefined}
        >
          {body}
        </Text>
      </View>
      {rating || open ? (
        <Button
          label={rating ? 'Edit rating' : 'Rate it'}
          variant={rating ? 'soft' : 'primary'}
          disabled={disabled}
          onPress={onRate}
          style={styles.cardButton}
        />
      ) : null}
    </View>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <Text variant="caption" color="textMuted" style={styles.note}>
      {children}
    </Text>
  );
}

function AskWeather({ hasPlace, onPlace }: { hasPlace: boolean; onPlace: () => void }) {
  return (
    <View style={styles.padded}>
      <Text variant="heading">How does it feel outside?</Text>
      <Text color="textMuted">
        {hasPlace
          ? 'The forecast could not be loaded. Try again, or pick one for today.'
          : 'Pick one for today, or use the forecast for where you are.'}
      </Text>
      <ManualPicker weather={null} />
      {hasPlace ? (
        <>
          <Button label="Try again" variant="secondary" onPress={() => void refreshWeather({ force: true })} />
          <Button label="Change the place" variant="quiet" onPress={onPlace} />
        </>
      ) : (
        <Button label="Use the forecast" variant="secondary" onPress={onPlace} />
      )}
    </View>
  );
}

type Need = Extract<SuggestProblem, { kind: 'missing' }>['needs'][number];
const ADD: Record<Need, { category: Category; label: string; none: string; resting: string }> = {
  base: {
    category: 'tshirt', label: 'Add T-shirt',
    none: 'You have no T-shirt yet.', resting: 'Your T-shirts are in the laundry or do not fit the day.',
  },
  bottom: {
    category: 'pants', label: 'Add pants',
    none: 'You have no pants yet.', resting: 'Your pants and shorts are in the laundry or do not fit the day.',
  },
  shoes: {
    category: 'shoes', label: 'Add shoes',
    none: 'You have no shoes yet.', resting: 'Your shoes are put away or out of season.',
  },
};

/** For an account without T-shirts or pants among its categories. */
const INSTEAD: Partial<Record<Need, { category: Category; label: string; none: string }>> = {
  base: { category: 'top', label: 'Add top', none: 'You have no top or dress yet.' },
  bottom: { category: 'skirt', label: 'Add skirt', none: 'You have no skirt, pants or dress yet.' },
};

const NEED_WORDS: Record<Need, string> = { base: 'tops', bottom: 'bottoms', shoes: 'shoes' };

function Missing({ needs, garments, onAdd, occasion, date }: {
  needs: readonly Need[];
  garments: readonly Garment[];
  onAdd: (category: Category) => void;
  occasion: Occasion | null;
  date: string;
}) {
  const enabled = useEnabledCategories();
  return (
    <View style={styles.padded}>
      <Text variant="heading">Almost an outfit</Text>
      {needs.map((need) => {
        const usual = ADD[need];
        const other = INSTEAD[need];
        const { category, label, none, resting } =
          other && !enabled.includes(usual.category) && enabled.includes(other.category) ? { ...usual, ...other } : usual;
        const owned = garments.some((garment) => CATEGORY_INFO[garment.category].slot === need);
        return (
          <View key={need} style={styles.need}>
            <Text color="textMuted">
              {occasion ? `No ${NEED_WORDS[need]} tagged ${OCCASION_LABELS[occasion]} yet.` : owned ? resting : none}
            </Text>
            <Button label={label} variant="secondary" onPress={() => onAdd(category)} />
          </View>
        );
      })}
      {occasion ? (
        <Button label="Use All" variant="secondary" onPress={() => setOccasion(date, null)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: spacing.sm, paddingBottom: spacing.md },
  weather: { paddingHorizontal: spacing.md },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  note: { paddingHorizontal: spacing.md },
  need: { gap: spacing.sm, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { flexGrow: 1, flexBasis: '40%', borderRadius: radius.full, minHeight: 50 },
  wearing: {
    position: 'absolute', left: 14, top: 14, height: 34, flexDirection: 'row', alignItems: 'center',
    gap: spacing.xs, paddingLeft: spacing.sm + 2, paddingRight: spacing.md - 2, borderRadius: radius.full,
  },
  wearingIcon: { width: 16, height: 16 },
  bold: { fontWeight: '700' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  badge: { width: 34, height: 34, borderRadius: radius.md - 2, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  badgeIcon: { width: 19, height: 19 },
  grow: { flex: 1, gap: 2 },
  cardButton: { borderRadius: radius.full },
  fill: { flex: 1 },
});
