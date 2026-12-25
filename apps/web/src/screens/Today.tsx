'use client';

import type { SuggestProblem } from '@oevfits/core/outfits/types';
import { displayName } from '@oevfits/core/wardrobe/categories';
import { OCCASIONS, type Occasion } from '@oevfits/core/wardrobe/types';
import { Button, Card, Chip, EmptyState, IconButton, Loading, Page, Row, Rows } from 'oev-design-system/web';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { dayOf as isoDay, scoreOf } from '../cloud/closet';
import { fetchFeed, nameOf, type Post } from '../cloud/social';
import { chooseOutfit, rejectOutfit, undoChoice } from '../cloud/wear';
import { useCloset } from '../closet';
import { Link } from '../router';
import { Avatar } from '../ui/Avatar';
import { GarmentImage } from '../ui/GarmentImage';
import { Icon } from '../ui/icons';
import { ClosetLoading } from '../ui/ClosetLoading';
import { Problem } from '../ui/Problem';
import { ShareWithFriends } from '../social/ShareWithFriends';
import { usePlan } from '../plan/usePlan';
import { useLoad } from '../useLoad';
import { useWeather } from '../weather/useWeather';
import { WeatherCard } from '../weather/WeatherCard';
import { dayOf, longDate, sortItems, stars } from './days';
import { RateForm } from './RateForm';

/** As in src/profile/occasions.ts. */
const OCCASION_LABELS: Record<Occasion, string> = {
  everyday: 'Everyday', work: 'Work', sport: 'Sport', 'going-out': 'Going out', formal: 'Formal',
};

const NEED_WORDS: Partial<Record<string, string>> = { base: 'a top', bottom: 'a bottom', shoes: 'shoes' };
const listOf = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** As on the phone's Today. */
function problemText(problem: SuggestProblem, shown: number): string {
  if (problem.kind === 'rejected') return 'You said "Not for me" to the other outfits.';
  if (problem.kind === 'missing') return 'Some pieces are missing for a full outfit.';
  if (shown === 0) return 'You have seen every combination that fits the weather. More clothes give more to choose from.';
  return `${shown === 1 ? 'Only one outfit fits' : `Only ${shown} outfits fit`} today. More clothes give more to choose from.`;
}

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

/** The newest fit checks of friends. */
const fetchShared = async (): Promise<Post[]> => (await fetchFeed()).filter((post) => !post.mine).slice(0, 4);

export function Today() {
  const { closet, reload } = useCloset();
  const weather = useWeather();
  const planning = usePlan(weather.weather, reload);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rating, setRating] = useState(false);
  const feed = useLoad(fetchShared);

  const today = isoDay(new Date());
  // eslint-disable-next-line react-hooks/purity -- The day is read again on every render, as it may have changed.
  const yesterday = isoDay(new Date(Date.now() - 86_400_000));
  // Once the web has planned, only what fits the locks and the occasion; until then, what the phone made.
  const planned = planning.plan;
  const suggestions = useMemo(() => {
    if (!closet) return [];
    const shown = planned && new Set([planned.chosen, ...planned.outfits].flatMap((outfit) => (outfit ? [outfit.id] : [])));
    return [...closet.outfits.values()]
      .filter((outfit) => outfit.date === today && outfit.outcome !== 'rejected')
      // As on the phone: what is chosen stays; others only while every piece is available.
      .filter((outfit) => outfit.outcome === 'chosen' || (shown ? shown.has(outfit.id)
        : outfit.items.every(({ garmentId }) => closet.garments.get(garmentId)?.status === 'available')))
      .sort((a, b) => a.position - b.position);
  }, [closet, today, planned]);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + i);
    return { date: isoDay(day), label: WEEKDAY.format(day) };
  }), []);

  const count = suggestions.length;
  const chosenId = suggestions.find((outfit) => outfit.outcome === 'chosen')?.id;
  // Open on what is worn today, once it is known.
  useEffect(() => {
    if (chosenId) setIndex(suggestions.findIndex((outfit) => outfit.id === chosenId));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Only a new choice moves it, not every new list.
  }, [chosenId]);
  const current = count ? suggestions[Math.min(index, count - 1)] : undefined;
  const chosen = suggestions.find((outfit) => outfit.outcome === 'chosen');

  /** One change at a time; the page reloads from the cloud after it, like the phone after a sync. */
  const act = useCallback(async (change: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await change();
    } catch {
      setFailed(true);
    }
    reload();
    setBusy(false);
  }, [busy, reload]);

  const wear = useCallback(() => current && current.outcome !== 'chosen' && act(() => chooseOutfit(current.id, weather.weather)), [act, current, weather.weather]);
  const reject = useCallback(() => current && act(async () => {
    await rejectOutfit(current.id);
    setIndex((value) => Math.max(0, Math.min(value, count - 2)));
  }), [act, current, count]);
  const step = useCallback((by: number) => count > 1 && setIndex((value) => (Math.min(value, count - 1) + by + count) % count), [count]);

  // ← previous, → next, Space wear this, X not for me. Not while typing or while a dialog asks something.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'ArrowRight') step(1);
      else if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'x' || event.key === 'X') void reject();
      else if (event.key === ' ' && target.tagName !== 'BUTTON' && target.tagName !== 'A') {
        event.preventDefault();
        void wear();
      } else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, reject, wear]);

  if (!closet) return <ClosetLoading title="Today’s fit" />;
  const before = dayOf(closet, yesterday);
  const pieces = current ? sortItems(current.items).map((item) => closet.garments.get(item.garmentId)) : undefined;
  const isChosen = current?.outcome === 'chosen';
  const shared = feed.data;

  const noOutfit = () => {
    if (chosen) return <EmptyState title="Nothing else for today" />;
    if (planning.busy || (weather.weather && !planning.plan && !planning.failed)) return <Loading label="Making today’s outfits…" />;
    if (!weather.weather) return <EmptyState title="What’s the weather?" body="Pick where you are in the Weather card, so outfits suit the day." />;
    // Before the plan, which may be an older one.
    if (planning.failed) {
      return <EmptyState title="Your outfits could not be made" body="Check your connection and try again." action={{ label: 'Try again', onPress: planning.showOthers }} />;
    }
    const problem = planning.plan?.problem;
    if (problem?.kind !== 'missing') {
      return <EmptyState title="Nothing new for today" body={problem ? problemText(problem, 0) : 'You have seen every combination that fits the weather.'} />;
    }
    const needs = listOf(problem.needs.map((need) => NEED_WORDS[need] ?? need));
    return planning.occasionsOn && planning.occasion ? (
      <EmptyState title="Almost an outfit" body={`You need ${needs} tagged ${OCCASION_LABELS[planning.occasion]}. Tag pieces in your wardrobe, or see all your clothes.`}
        action={{ label: 'Show all clothes', onPress: () => planning.setOccasion(null) }} />
    ) : (
      <EmptyState title="Almost an outfit" body={`Add ${needs} that you can wear today.`} action={{ label: 'Add a piece', href: '/wardrobe/add' }} />
    );
  };

  return (
    <Page title={chosen ? 'Wearing today' : 'Today’s fit'} subtitle={longDate(today)}>

      <div className="row">
        <section className="main-col" aria-label="Today's outfit">
          {(planning.occasionsOn || planning.locks.length > 0) && !chosen && (
            <div className="stack-s">
              {planning.occasionsOn && (
                <div className="chips" role="group" aria-label="Occasion">
                  {[null, ...OCCASIONS].map((value) => (
                    <Chip key={value ?? 'all'} label={value ? OCCASION_LABELS[value] : 'All'} selected={planning.occasion === value}
                      onPress={() => planning.setOccasion(value)} />
                  ))}
                </div>
              )}
              {planning.locks.length > 0 && (
                <div className="chips" aria-label="Locked in">
                  <span className="small muted locked-label"><Icon name="lock" size={14} /> Locked in</span>
                  {planning.locks.map((lock) => {
                    const garment = closet.garments.get(lock.id);
                    return (
                      <button key={lock.id} type="button" className="oev-chip oev-selected" onClick={() => planning.unlock(lock.id)} disabled={planning.busy}
                        aria-label={`Unlock ${garment ? displayName(garment) : 'piece'}`}>
                        {garment ? displayName(garment) : 'A piece'} <Icon name="close" size={12} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <Card className="hero">
            {current && pieces ? (
              <>
                <div className="hero-pieces">
                  {pieces.map((garment, i) => {
                    const isLocked = !!garment && planning.locks.some((lock) => lock.id === garment.id);
                    return (
                      <div key={garment?.id ?? i} className="piece-wrap">
                        <GarmentImage garment={garment} large />
                        {garment && !isChosen && (
                          <IconButton className={isLocked ? 'lock-toggle on' : 'lock-toggle'} size={32} icon={<Icon name="lock" size={16} />}
                            label={isLocked ? `Unlock ${displayName(garment)}` : `Lock in ${displayName(garment)}`}
                            title={isLocked ? 'Unlock' : 'Lock in: every outfit wears this'} disabled={planning.busy}
                            onPress={() => (isLocked ? planning.unlock(garment.id) : planning.lock(garment))} />
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="small muted">{pieces.filter((g) => !!g).map((g) => displayName(g!)).join(' · ')}</p>
                {planning.plan?.why[current.id] && <p className="small">{planning.plan.why[current.id]}</p>}
                {count > 1 && <p className="outfit-count" aria-live="polite">Outfit {Math.min(index, count - 1) + 1} of {count}</p>}
                <div className="actions">
                  <IconButton size={56} label="Previous outfit" title="Previous outfit (←)" icon={<Icon name="left" size={22} />} onPress={() => step(-1)} disabled={count < 2} />
                  {isChosen ? (
                    <Button variant="soft" large className="grow" icon={<Icon name="check" size={20} />} label="Wearing this · Undo" loading={busy} onPress={() => void act(() => undoChoice(today))} />
                  ) : (
                    <Button large className="grow" icon={<Icon name="check" size={20} />} label={chosen ? 'Wear this instead' : 'Wear this'} loading={busy} onPress={() => void wear()} />
                  )}
                  <IconButton size={56} label="Next outfit" title="Next outfit (→)" icon={<Icon name="right" size={22} />} onPress={() => step(1)} disabled={count < 2} />
                </div>
                {isChosen && <ShareWithFriends date={today} weather={weather.weather} />}
                <p className="keys small muted"><span><kbd>←</kbd> previous</span><span><kbd>Space</kbd> wear this</span><span><kbd>→</kbd> next</span><span><kbd>X</kbd> not for me</span></p>
                {failed && <Problem text="That was not saved. Check your connection and try again." />}
                {!chosen && (
                  <div className="actions-row">
                    {!isChosen && (
                      <Button variant="secondary" small icon={<Icon name="close" size={14} />} label="Not for me" title="Not for me (X)" disabled={busy} onPress={() => void reject()} />
                    )}
                    <Button variant="secondary" small label="Show others" loading={planning.busy} disabled={busy || !weather.weather} onPress={planning.showOthers} />
                    {planning.outdated && (
                      <>
                        <span className="small muted">The weather changed since these were made.</span>
                        <Button variant="quiet" small label="New outfits" disabled={planning.busy} onPress={planning.startAgain} />
                      </>
                    )}
                  </div>
                )}
                {planning.failed && <Problem text="New outfits could not be made. Check your connection and try again." />}
                {planning.plan?.problem && !chosen && <p className="small muted">{problemText(planning.plan.problem, count)}</p>}
                <p className="small muted">Your phone picks it up the next time it syncs.</p>
              </>
            ) : noOutfit()}
          </Card>
          {count > 1 && (
            <div className="stack-s">
              <h2>All of today&apos;s fits</h2>
              <div className="next-fits">
                {suggestions.map((outfit, i) => (
                  <button key={outfit.id} type="button" className={`oev-card next-fit${current?.id === outfit.id ? ' selected' : ''}`} onClick={() => setIndex(i)}
                    aria-label={`Fit ${i + 1}${outfit.outcome === 'chosen' ? ', wearing' : ''}`} aria-pressed={current?.id === outfit.id}>
                    {sortItems(outfit.items).slice(0, 4).map((item) => <GarmentImage key={item.garmentId} garment={closet.garments.get(item.garmentId)} />)}
                    {outfit.outcome === 'chosen' && <Chip className="corner" label="Wearing" selected />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="side">
          <WeatherCard state={weather} />

          <Card title="Yesterday">
            {before ? (
              <>
                <div className="outfit-strip">{before.garments.map((garment, i) => <GarmentImage key={garment?.id ?? i} garment={garment} />)}</div>
                <div className="actions-row">
                  <span className="small muted">{before.rating ? `Rated ${stars(scoreOf(before.rating))}` : 'Not rated yet.'}</span>
                  <Button variant="quiet" small label={before.rating ? 'Change' : 'Rate it'} aria-label={before.rating ? 'Change yesterday’s rating' : 'Rate yesterday'} onPress={() => setRating(true)} />
                </div>
                {rating && <RateForm day={before} onDone={(changed) => { setRating(false); if (changed) reload(); }} />}
              </>
            ) : <p className="small muted">No outfit logged.</p>}
          </Card>

          <Card title="This week">
            <div className="week">
              {week.map((day) => (
                <div key={day.date} className="week-day">
                  <span className="small muted">{day.label}</span>
                  <span className={`week-box${closet.wears.has(day.date) ? ' on' : ''}${day.date === today ? ' today' : ''}`} />
                </div>
              ))}
            </div>
          </Card>

          <Card title="Shared by friends" action={<Link href="/friends" className="link small">See all</Link>}>
            {feed.error ? <Problem text="Your friends’ fits could not be loaded." onRetry={feed.reload} /> : !shared && <Loading />}
            {shared?.length === 0 && <p className="small muted">No fit checks from friends yet.</p>}
            <Rows label="Shared by friends">
              {shared?.map((post) => (
                <Row key={post.id} href={`/friends/${post.id}`} title={nameOf(post)} lines={[post.date === today ? 'Today' : longDate(post.date)]} picture={<Avatar person={post} size={44} />} />
              ))}
            </Rows>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
