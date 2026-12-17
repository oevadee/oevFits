import { useRouter } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

import { Button, EmptyState, Screen, Text } from '@/components';
import { spacing, useTheme } from '@/theme';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Category, Garment } from '@/wardrobe/types';
import { refreshWeather } from '@/weather';
import { ManualPicker } from '@/weather/ManualPicker';

import type { DayOutfit, SuggestProblem } from '../types';
import { OutfitPager } from './OutfitPager';
import { OutfitTile } from './OutfitTile';
import { reason } from './reason';
import { useToday } from './useToday';
import { WeatherLine } from './WeatherLine';

/** Header and tab bar. */
const BARS = 44 + 49;
/** The weather line, dots, sentence and buttons, at the default text size. */
const AROUND_TILE = 270;
const MIN_TILE = 200;

/** Leaves room for the buttons, also on a small phone and with larger text. */
function tileHeightFor(width: number, height: number, fontScale: number): number {
  const { top, bottom } = initialWindowMetrics?.insets ?? { top: 47, bottom: 34 };
  const room = height - top - bottom - BARS - AROUND_TILE * Math.max(1, fontScale);
  return Math.round(Math.min(width * 1.3, Math.max(MIN_TILE, room)));
}

export function TodayScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const today = useToday();
  const { plan, weather, garments } = today;

  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);
  const garmentsOf = (outfit: DayOutfit) => outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []);

  const tileWidth = width - 2 * spacing.md;
  const tileHeight = tileHeightFor(tileWidth, height, fontScale);
  // Outfits made for other weather may be wrong for this one, so then say nothing about it.
  const sentenceOf = (outfit: DayOutfit, position: number) =>
    weather && plan && !today.outdated
      ? reason({
          plan: outfit, garments: garmentsOf(outfit), weather, history: plan.history,
          tooLight: today.tooLight, position,
        })
      : null;

  const openWeather = () => router.navigate('/weather');
  const open = (garment: Garment) => router.navigate({ pathname: '/garment/[id]', params: { id: garment.id } });
  const add = (category?: Category) => router.navigate({ pathname: '/add', params: category ? { category } : {} });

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
          body="Photograph a T-shirt, pants and shoes, and your first outfit appears here."
          action={{ label: 'Add garment', onPress: () => add() }}
        />
      );
    }
    if (plan.chosen) {
      const { chosen } = plan;
      const sentence = sentenceOf(chosen, 0);
      return (
        <View style={styles.padded}>
          <Text variant="heading">{'Today\u2019s outfit'}</Text>
          <OutfitTile
            garments={garmentsOf(chosen)}
            width={tileWidth}
            height={tileHeight}
            title={'Today\u2019s outfit'}
            onOpen={open}
          />
          {sentence ? <Text>{sentence}</Text> : null}
          <Button label="Change" variant="secondary" disabled={today.busy} onPress={() => void today.change()} />
        </View>
      );
    }
    if (plan.outfits.length > 0) {
      return (
        <>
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
          <OutfitPager
            outfits={plan.outfits}
            garmentsOf={garmentsOf}
            sentenceOf={sentenceOf}
            width={width}
            tileHeight={tileHeight}
            busy={today.busy}
            onOpen={open}
            onWear={(outfit) => void today.wear(outfit)}
            onReject={(outfit) => void today.reject(outfit)}
            onMore={async () => (await today.showOthers())?.addedIds ?? null}
          />
          {plan.problem ? (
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
      return <Missing needs={plan.problem.needs} garments={garments} onAdd={add} />;
    }
    return (
      <EmptyState
        title="Nothing new for today"
        body="Every combination that fits the weather was worn recently or is not for you. More clothes give more to choose from."
        action={{ label: 'Add garment', onPress: () => add() }}
      />
    );
  };

  return (
    <Screen scroll padded={false} style={styles.screen}>
      {garments.length > 0 && (weather || plan?.chosen || plan?.outfits.length) ? (
        <View style={styles.weather}>
          <WeatherLine weather={weather} place={today.place} failed={today.weatherFailed} onPress={openWeather} />
        </View>
      ) : null}
      {content()}
    </Screen>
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
    none: 'You have no T-shirt yet.', resting: 'Your T-shirts are in the laundry or out of season.',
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

function Missing({ needs, garments, onAdd }: {
  needs: readonly Need[];
  garments: readonly Garment[];
  onAdd: (category: Category) => void;
}) {
  return (
    <View style={styles.padded}>
      <Text variant="heading">Almost an outfit</Text>
      {needs.map((need) => {
        const { category, label, none, resting } = ADD[need];
        const owned = garments.some((garment) => CATEGORY_INFO[garment.category].slot === need);
        return (
          <View key={need} style={styles.need}>
            <Text color="textMuted">{owned ? resting : none}</Text>
            <Button label={label} variant="secondary" onPress={() => onAdd(category)} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: spacing.sm, paddingBottom: spacing.md },
  weather: { paddingHorizontal: spacing.md },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  note: { paddingHorizontal: spacing.md },
  need: { gap: spacing.sm, paddingVertical: spacing.sm },
  fill: { flex: 1 },
});
