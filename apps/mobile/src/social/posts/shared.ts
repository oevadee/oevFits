import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { describeFeels, describeRain } from '@oevfits/core/weather/describe';
import type { DayWeather } from '@oevfits/core/weather/types';
import { File } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';

import { createChanges } from '@/db/changes';
import { createId } from '@/db/id';
import { CloudCallError, getSyncStatus, postFiles, type CloudCallProblem } from '@/sync';

import { problemOf } from '../problems';
import * as api from './api';
import { discard, prepareCutout, preparePhoto } from './prepare';

/**
 * Which days the owner shared, by date, with the id of each post. Loaded from the cloud once per
 * account, and kept up to date by sharing and unsharing here.
 */
const { subscribe, notify } = createChanges();
let days: Map<string, api.SharedDay> | null = null;
let owner: string | null = null;
let loading: Promise<void> | null = null;
/** Days being shared or unshared right now. */
const busy = new Set<string>();

function current(): Map<string, api.SharedDay> | null {
  const email = getSyncStatus().email;
  if (owner !== email) {
    owner = email;
    days = null;
  }
  return days;
}

export function loadSharedDays(): Promise<void> {
  const email = getSyncStatus().email;
  if (current() !== null || email === null) return Promise.resolve();
  loading ??= api
    .fetchSharedDays()
    .then((loaded) => {
      // Another account signed in meanwhile: these are not its days.
      if (getSyncStatus().email !== email) return;
      days = loaded;
      notify();
    })
    .catch(() => {
      // Asked again next time a share button shows.
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

export type SharedState = { known: boolean; postId: string | null; photoPath: string | null; busy: boolean };

let snapshot = new Map<string, SharedState>();
function stateOf(date: string): SharedState {
  const map = current();
  const day = map?.get(date);
  const next = { known: map !== null, postId: day?.postId ?? null, photoPath: day?.photoPath ?? null, busy: busy.has(date) };
  const old = snapshot.get(date);
  if (old && old.known === next.known && old.postId === next.postId && old.photoPath === next.photoPath && old.busy === next.busy) {
    return old;
  }
  snapshot = new Map(snapshot).set(date, next);
  return next;
}

export function useSharedDay(date: string): SharedState {
  const state = useSyncExternalStore(subscribe, () => stateOf(date));
  useEffect(() => {
    void loadSharedDays();
  }, []);
  return state;
}

export type ShareResult = 'ok' | CloudCallProblem | 'failed';

export const weatherOf = (weather: DayWeather | null): api.PostWeather | null =>
  weather ? { feelsDay: Math.round(weather.feelsDay), text: `${describeFeels(weather)} \u00B7 ${describeRain(weather)}` } : null;

/**
 * Shares what was worn on `date`: smaller copies of the cutouts, and the photo of the outfit when
 * there is one. Sharing the day again replaces the post; its hearts and comments stay.
 * `photo` undefined keeps the photo the post has, null takes it away.
 */
export async function shareDay(input: {
  date: string;
  garments: readonly Garment[];
  weather: DayWeather | null;
  photo?: { uri: string; width?: number; height?: number } | null;
}): Promise<ShareResult> {
  const { date, garments, weather } = input;
  if (busy.has(date) || garments.length === 0) return 'failed';
  const email = getSyncStatus().email;
  busy.add(date);
  notify();
  const folder = `${date}-${createId(Date.now())}`;
  const made: string[] = [];
  const uploaded: string[] = [];
  try {
    const items: api.PostItem[] = [];
    for (const [index, garment] of garments.entries()) {
      const copy = await prepareCutout(garment.photo.cutoutPath, garment.photo);
      made.push(copy.uri);
      const path = await postFiles.upload(`${folder}/${index}.webp`, new File(copy.uri));
      uploaded.push(path);
      items.push({
        slot: CATEGORY_INFO[garment.category].slot,
        category: garment.category,
        colors: garment.colors.slice(0, 3),
        pattern: garment.pattern,
        warmth: garment.warmth,
        path,
        width: copy.width,
        height: copy.height,
      });
    }
    if (input.photo === undefined) await loadSharedDays();
    let photoPath = input.photo === undefined ? (current()?.get(date)?.photoPath ?? null) : null;
    if (input.photo) {
      const { width, height } = input.photo;
      const photo = await preparePhoto(input.photo.uri, width && height ? { width, height } : undefined);
      made.push(photo.uri);
      photoPath = await postFiles.upload(`${folder}/photo.jpg`, new File(photo.uri));
      uploaded.push(photoPath);
    }
    const { id, stale } = await api.sharePost({ date, items, weather: weatherOf(weather), photoPath });
    // The days of another account that signed in meanwhile stay as they are.
    if (getSyncStatus().email === email) days = new Map(current() ?? []).set(date, { postId: id, photoPath });
    // The old files of the day. Left behind when this fails, which costs only a little room.
    postFiles.remove(stale).catch(() => {});
    return 'ok';
  } catch (error) {
    if (!(error instanceof CloudCallError)) console.warn('Could not share the outfit', error);
    postFiles.remove(uploaded).catch(() => {});
    return problemOf(error, 'failed' as const);
  } finally {
    made.forEach(discard);
    busy.delete(date);
    notify();
  }
}

export async function unshareDay(date: string): Promise<ShareResult> {
  if (busy.has(date)) return 'failed';
  const email = getSyncStatus().email;
  busy.add(date);
  notify();
  try {
    const paths = await api.unsharePost(date);
    if (getSyncStatus().email === email) {
      const map = new Map(current() ?? []);
      map.delete(date);
      days = map;
    }
    postFiles.remove(paths).catch(() => {});
    return 'ok';
  } catch (error) {
    return problemOf(error, 'failed' as const);
  } finally {
    busy.delete(date);
    notify();
  }
}

/** For tests. */
export function resetSharedDays(): void {
  days = null;
  owner = null;
  loading = null;
  busy.clear();
  snapshot = new Map();
}
