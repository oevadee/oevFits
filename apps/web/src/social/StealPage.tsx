'use client';

import { stealTheLook } from '@oevfits/core/outfits/engine/steal';
import type { StolenOutfit } from '@oevfits/core/outfits/engine/steal';
import { missingLine } from '@oevfits/core/social/steal/words';
import { displayName } from '@oevfits/core/wardrobe/categories';
import { CATEGORIES, type Category } from '@oevfits/core/wardrobe/types';
import { Button, Card, ConfirmDialog, EmptyState, Loading, Page } from 'oev-design-system/web';
import { useCallback, useMemo, useState } from 'react';

import { dayOf } from '../cloud/closet';
import { fetchPost, nameOf } from '../cloud/social';
import { chooseOutfit } from '../cloud/wear';
import { useCloset } from '../closet';
import { cloudStore, loadSnapshot, type Snapshot } from '../plan/cloudStore';
import { useNavigate } from '../router';
import { supabase } from '../supabase';
import { GarmentImage } from '../ui/GarmentImage';
import { Icon } from '../ui/icons';
import { Failed, Problem } from '../ui/Problem';
import { useLoad } from '../useLoad';
import { PostCard } from './PostCard';
import { PostGone } from './PostPage';

/** "Try another" goes through these, then starts over. */
const OUTFITS = 12;

/** What is locked in, and the categories switched on (null: all), as set on the phone. */
async function fetchChoices(): Promise<{ locked: string[]; categories: Category[] | null }> {
  const { data, error } = await supabase.from('profiles').select('locked, categories').is('deleted_at', null).maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as { locked?: unknown; categories?: unknown } | null;
  return {
    locked: Array.isArray(row?.locked) ? row.locked.flatMap((lock) => (typeof lock?.id === 'string' ? [lock.id as string] : [])) : [],
    categories: Array.isArray(row?.categories) ? CATEGORIES.filter((category) => (row.categories as unknown[]).includes(category)) : null,
  };
}

const wornOn = (snapshot: Snapshot, date: string) => snapshot.wears.find((wear) => wear.date === date);

/** The closest outfit to a friend's fit, from your own clothes. */
export function StealPage({ id }: { id: string }) {
  const { reload: reloadCloset } = useCloset();
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [post, snapshot, choices] = await Promise.all([fetchPost(id), loadSnapshot(), fetchChoices()]);
    return { post, snapshot, choices };
  }, [id]));
  const [index, setIndex] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const result = useMemo(() => (data?.post
    ? stealTheLook({ look: data.post.items, garments: data.snapshot.garments, ...data.choices, count: OUTFITS })
    : null), [data]);
  const byId = useMemo(() => new Map(data?.snapshot.garments.map((garment) => [garment.id, garment])), [data]);

  const wear = async (outfit: StolenOutfit) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const date = dayOf(new Date());
      // Read again, so that the outfit goes after everything today already has.
      const snapshot = await loadSnapshot();
      const day = await cloudStore(snapshot).saveDayOutfits(date, [{
        items: outfit.items, score: outfit.closeness, rare: false,
        breakdown: { warmth: 0, taste: 0, colour: 0, freshness: 0, pattern: 0 },
      }], 'append');
      // The day comes back in order, so the new one is last.
      const saved = day.at(-1);
      if (!saved) throw new Error('The outfit was not saved');
      await chooseOutfit(saved.id);
      reloadCloset();
      navigate('/');
    } catch (failure) {
      console.warn('Could not wear the outfit', failure);
      setFailed(true);
      setBusy(false);
    }
  };

  const post = data?.post;
  const outfit = result?.outfits.length ? result.outfits[index % result.outfits.length]! : null;
  const garments = outfit ? outfit.items.flatMap(({ garmentId }) => byId.get(garmentId) ?? []) : [];
  const missing = result ? missingLine(result.missing) : null;
  const worn = data && wornOn(data.snapshot, dayOf(new Date()));
  const rated = worn && data.snapshot.ratings.some(({ wearId }) => wearId === worn.id);

  return (
    <Page
      title={post ? `Your take on ${nameOf(post)}’s fit` : 'Steal the look'}
      subtitle={result && result.outfits.length > 1 && `Match ${(index % result.outfits.length) + 1} of ${result.outfits.length}`}
      back={post ? { href: `/friends/${id}`, label: 'Fit check' } : { href: '/friends', label: 'Friends' }}
    >
      {!data && (error ? <Failed title="This fit could not be loaded" onRetry={reload} /> : <Loading label="Matching your clothes…" />)}
      {data && !post && <PostGone />}
      {post && (
        <div className="row">
          <section className="main-col" aria-label="Your closest outfit">
            <Card className="hero">
              {outfit ? (
                <>
                  <p className="muted">The closest you have to {nameOf(post)}’s fit.{data.choices.locked.length > 0 && ' Pieces you locked in stay in.'}</p>
                  <div className="hero-pieces">
                    {garments.map((garment) => (
                      <GarmentImage key={garment.id} large
                        garment={{ ...garment, thumbnail: garment.photo.thumbnailPath || null, cutout: garment.photo.cutoutPath || null, original: garment.photo.originalPath || null }} />
                    ))}
                  </div>
                  <p className="small muted">{garments.map((garment) => displayName(garment)).join(' · ')}</p>
                  {missing && <p className="small">{missing}</p>}
                  <div className="actions">
                    <Button large className="grow" icon={<Icon name="check" size={20} />} label="Wear this" loading={busy} onPress={() => (worn ? setAsking(true) : void wear(outfit))} />
                    {result!.outfits.length > 1 && <Button variant="secondary" large label="Try another" disabled={busy} onPress={() => setIndex(index + 1)} />}
                  </div>
                  <ConfirmDialog open={asking} title="Wear this one instead?" confirmLabel="Wear this instead" cancelLabel="Keep mine"
                    message={rated ? 'It replaces today’s outfit. You rated that one already, and the rating will be removed.' : 'It replaces today’s outfit.'}
                    onConfirm={() => { setAsking(false); void wear(outfit); }} onCancel={() => setAsking(false)} />
                  {failed && <Problem text="That was not saved. Check your connection and try again." />}
                </>
              ) : (
                <EmptyState title="Nothing close in your wardrobe" body={missing ?? 'None of your clothes match this fit yet.'}
                  action={{ label: 'Add a piece', href: '/wardrobe/add' }} />
              )}
            </Card>
          </section>
          <aside className="side"><PostCard post={post} steal={false} /></aside>
        </div>
      )}
    </Page>
  );
}
