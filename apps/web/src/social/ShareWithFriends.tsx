import type { DayWeather } from '@oevfits/core/weather/types';
import { Button } from 'oev-design-system/web';
import { useEffect, useState } from 'react';

import { fetchSharedDay, type SharedDay } from '../cloud/social';
import { useCloset } from '../closet';
import { Link } from '../router';
import { Confirm } from '../ui/Confirm';
import { FileButton } from '../ui/FileButton';
import { Icon } from '../ui/icons';
import { Problem } from '../ui/Problem';
import { shareDay, shareWords, unshareDay } from './share';

/**
 * Below an outfit that was worn: one click shares that day with friends. Once shared, a photo can be
 * added and the post taken back. `weather` is for a day whose own weather was not kept.
 */
export function ShareWithFriends({ date, weather = null }: { date: string; weather?: DayWeather | null }) {
  const { closet, userId } = useCloset();
  // Undefined until the cloud answered.
  const [shared, setShared] = useState<SharedDay | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const wear = closet?.wears.get(date);

  useEffect(() => {
    let live = true;
    fetchSharedDay(date).then(
      (day) => live && setShared((known) => known ?? day),
      // Sharing asks again, and says so when that fails too.
      () => live && setShared((known) => known ?? null),
    );
    return () => { live = false; };
  }, [date]);

  const outfit = wear && closet?.outfits.get(wear.outfitId);
  if (!wear || !outfit?.items.some(({ garmentId }) => closet?.garments.has(garmentId))) return null;

  const run = async (change: () => Promise<SharedDay | null>, words: (error: unknown) => string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      setShared(await change());
    } catch (error) {
      console.warn('Could not change the fit check', error);
      setProblem(words(error));
    } finally {
      setBusy(false);
    }
  };
  const share = (photo?: Blob | null) => run(() => shareDay({ userId, date, wearId: wear.id, weather, photo }), shareWords);
  const unshare = () => run(
    () => unshareDay(date).then(() => null),
    () => 'It could not be taken back. Check your connection and try again.',
  );

  return (
    <div className="share-box">
      {shared ? (
        <div className="actions-row small">
          <Link href={`/friends/${shared.postId}`} className="link">Shared with friends</Link>
          <FileButton variant="quiet" small label={shared.photoPath ? 'Change photo' : 'Add a photo'} loading={busy} onFile={(file) => void share(file)} />
          {shared.photoPath && <Button variant="quiet" small label="Remove photo" disabled={busy} onPress={() => void share(null)} />}
          <Confirm label="Unshare" title="Take this fit back?" message="Friends stop seeing it, with its hearts and comments." yes="Unshare" disabled={busy} onConfirm={() => void unshare()} />
        </div>
      ) : (
        <Button variant="secondary" icon={<Icon name="friends" size={18} />} label="Share with friends" loading={busy} disabled={shared === undefined} onPress={() => void share()} />
      )}
      {problem && <Problem text={problem} />}
    </div>
  );
}
