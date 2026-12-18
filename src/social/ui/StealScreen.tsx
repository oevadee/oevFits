import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, EmptyState, Screen, Text } from '@/components';
import { stealTheLook } from '@/outfits/engine';
import { LockedBar } from '@/outfits/lock/LockedBar';
import { useLocks } from '@/outfits/lock/store';
import { toggleLock } from '@/outfits/lock/words';
import { chooseOutfit, saveDayOutfits } from '@/outfits/storage';
import { OutfitTile } from '@/outfits/today/OutfitTile';
import { useEnabledCategories } from '@/profile/useCategories';
import { getWornDay } from '@/ratings/storage';
import { CloudCallError } from '@/sync';
import { spacing, useTheme } from '@/theme';
import { useDayWeather } from '@/weather';
import { useGarments } from '@/wardrobe/storage';
import type { Garment } from '@/wardrobe/types';

import { nameOf } from '../friends/names';
import * as api from '../posts/api';
import type { Post } from '../posts/api';
import { getFeed } from '../posts/feed';
import { missingLine } from '../steal/words';
import { PROBLEM_WORDS } from './words';

const AVAILABLE = ['available' as const];
/** "Try another" goes through these, then starts over. */
const OUTFITS = 12;

/** The closest outfit to a friend's fit, from your own clothes. */
export function StealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [post, setPost] = useState<Post | null | undefined>(() => getFeed().posts.find((entry) => entry.id === postId));
  const [problem, setProblem] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [lockNote, setLockNote] = useState<string | null>(null);
  const [wearing, setWearing] = useState(false);
  const busy = useRef(false);
  const wardrobe = useGarments({ statuses: AVAILABLE });
  const locks = useLocks();
  const categories = useEnabledCategories();
  const { date, weather } = useDayWeather();

  useEffect(() => {
    if (post !== undefined) return;
    api.fetchPost(postId).then(setPost, (error: unknown) =>
      setProblem(PROBLEM_WORDS[error instanceof CloudCallError ? error.problem : 'unavailable']),
    );
  }, [post, postId]);

  const byId = useMemo(() => new Map(wardrobe.garments.map((garment) => [garment.id, garment])), [wardrobe.garments]);
  const result = useMemo(
    () =>
      post
        ? stealTheLook({
            look: post.items, garments: wardrobe.garments, locked: locks.map(({ id: lockId }) => lockId), categories, count: OUTFITS,
          })
        : null,
    [post, wardrobe.garments, locks, categories],
  );

  if (post === null) {
    return (
      <Screen>
        <EmptyState title="This fit is gone" body="Its owner took it back, or you are no longer friends." />
      </Screen>
    );
  }
  if (!post || !result || wardrobe.loading) {
    return (
      <Screen>
        {problem ? (
          <EmptyState title="This fit could not be loaded" body={problem} />
        ) : (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Matching your clothes" style={styles.fill} />
        )}
      </Screen>
    );
  }

  const outfit = result.outfits.length > 0 ? result.outfits[index % result.outfits.length]! : null;
  const garments = outfit ? outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []) : [];
  const missing = missingLine(result.missing);
  const tileWidth = width - 2 * spacing.md;
  const title = `Your take on ${nameOf(post)}\u2019s fit`;

  const wear = async () => {
    if (!outfit || busy.current) return;
    busy.current = true;
    setWearing(true);
    try {
      const day = await saveDayOutfits(date, [{
        items: outfit.items, score: outfit.closeness, rare: false,
        breakdown: { warmth: 0, taste: 0, colour: 0, freshness: 0, pattern: 0 },
      }], 'append');
      // The day comes back in order, so the new one is last.
      const saved = day[day.length - 1];
      if (!saved || !(await chooseOutfit(saved.id, weather))) throw new Error('The outfit was not saved');
      router.navigate('/');
    } catch (error) {
      console.error('Could not wear the outfit', error);
      Alert.alert('Could not choose this outfit', 'Please try again.');
    } finally {
      busy.current = false;
      setWearing(false);
    }
  };

  /** A rating belongs to what was worn, so it goes when something else is chosen. */
  const confirmWear = async () => {
    const worn = await getWornDay(date).catch(() => null);
    if (!worn) return void wear();
    Alert.alert(
      'Wear this one instead?',
      worn.rating ? 'You rated what you wore today. That rating will be removed.' : 'It replaces today\u2019s outfit.',
      [
        { text: 'Keep mine', style: 'cancel' },
        { text: 'Wear this', style: worn.rating ? 'destructive' : 'default', onPress: () => void wear() },
      ],
    );
  };

  return (
    <Screen scroll style={styles.content}>
      {outfit ? (
        <>
          <Text color="textMuted">
            {`The closest you have to ${nameOf(post)}\u2019s fit. Touch and hold a piece to lock it in.`}
          </Text>
          <LockedBar locks={locks} byId={byId} weather={weather} onPick={() => router.navigate('/lock')} />
          {lockNote ? <Text variant="caption" color="textMuted">{lockNote}</Text> : null}
          <OutfitTile
            garments={garments}
            width={tileWidth}
            height={Math.round(tileWidth * 1.15)}
            title={title}
            locked={new Set(locks.map(({ id: lockId }) => lockId))}
            onOpen={(garment: Garment) => router.navigate({ pathname: '/garment/[id]', params: { id: garment.id } })}
            onLock={(garment: Garment) => setLockNote(toggleLock(garment, locks, byId))}
          />
          {missing ? <Text color="textMuted">{missing}</Text> : null}
          <Button label="Wear this" onPress={() => void confirmWear()} loading={wearing} />
          {result.outfits.length > 1 ? (
            <Button label="Try another" variant="secondary" onPress={() => setIndex(index + 1)} disabled={wearing} />
          ) : null}
        </>
      ) : (
        <EmptyState
          title="Nothing close in your wardrobe"
          body={missing ?? 'None of your clothes match this fit yet.'}
          action={{ label: 'Add garment', onPress: () => router.navigate('/add') }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: spacing.md },
});
