import { roundCoordinate } from '@oevfits/core/weather/openMeteo';
import type { Place } from '@oevfits/core/weather/types';
import * as Location from 'expo-location';


const TIMEOUT_MS = 15_000;

export type Located = { status: 'found'; place: Place } | { status: 'denied' } | { status: 'failed' };

/** Asks for permission, so only call it after a tap on "Use my location". */
export async function locate(): Promise<Located> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return { status: 'denied' };
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 3_600_000, requiredAccuracy: 10_000 })) ??
      (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })));
    const latitude = roundCoordinate(position.coords.latitude);
    const longitude = roundCoordinate(position.coords.longitude);
    return { status: 'found', place: { name: await nameOf(latitude, longitude), latitude, longitude } };
  } catch (error) {
    console.warn('Could not find the location', error);
    return { status: 'failed' };
  }
}

async function nameOf(latitude: number, longitude: number): Promise<string> {
  try {
    const [address] = await withTimeout(Location.reverseGeocodeAsync({ latitude, longitude }));
    return address?.city ?? address?.subregion ?? address?.region ?? 'My location';
  } catch {
    // The forecast works without a name.
    return 'My location';
  }
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out')), TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
