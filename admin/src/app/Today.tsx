import { useCallback, useEffect, useMemo, useState } from 'react';

import type { SuggestProblem } from '@/outfits/types';
import { displayName } from '@/wardrobe/categories';
import { OCCASIONS, type Occasion } from '@/wardrobe/types';

import { dayOf as isoDay, scoreOf } from '../cloud/closet';
import { fetchFeed, nameOf, type Post } from '../cloud/social';
import { chooseOutfit, rejectOutfit, undoChoice } from '../cloud/wear';
import { useCloset } from '../closet';
import { Link } from '../router';
import { Avatar } from '../ui/Avatar';
import { GarmentImage } from '../ui/GarmentImage';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { ShareWithFriends } from '../social/ShareWithFriends';
import { usePlan } from '../plan/usePlan';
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

export function Today() {
  const { closet, reload } = useCloset();
  const weather = useWeather();
  const planning = usePlan(weather.weather, reload);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rating, setRating] = useState(false);
  const [shared, setShared] = useState<Post[] | undefined>(undefined);
  useEffect(() => {
    fetchFeed().then((posts) => setShared(posts.filter((post) => !post.mine).slice(0, 4)), () => setShared([]));
  }, []);

  const today = isoDay(new Date());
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

  // ← previous, → next, Space wear this, X not for me. Not while typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || event.metaKey || event.ctrlKey || event.altKey) return;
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

  if (!closet) return <Loading />;
  const before = dayOf(closet, yesterday);
  const pieces = current ? sortItems(current.items).map((item) => closet.garments.get(item.garmentId)) : undefined;
  const isChosen = current?.outcome === 'chosen';

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{longDate(today)}</span>
          <h1>{chosen ? 'Wearing today' : "Today's fit"}</h1>
        </div>
      </header>

      <div className="row">
        <section className="main-col" aria-label="Today's outfit">
          {(planning.occasionsOn || planning.locks.length > 0) && !chosen && (
            <div className="stack-s">
              {planning.occasionsOn && (
                <div className="chips" role="group" aria-label="Occasion">
                  {[null, ...OCCASIONS].map((value) => (
                    <button key={value ?? 'all'} className={planning.occasion === value ? 'chip active' : 'chip'}
                      aria-pressed={planning.occasion === value} onClick={() => planning.setOccasion(value)}>
                      {value ? OCCASION_LABELS[value] : 'All'}
                    </button>
                  ))}
                </div>
              )}
              {planning.locks.length > 0 && (
                <div className="chips" aria-label="Locked in">
                  <span className="small muted locked-label"><Icon name="lock" size={14} /> Locked in</span>
                  {planning.locks.map((lock) => {
                    const garment = closet.garments.get(lock.id);
                    return (
                      <button key={lock.id} className="chip active" onClick={() => planning.unlock(lock.id)} disabled={planning.busy}
                        aria-label={`Unlock ${garment ? displayName(garment) : 'piece'}`}>
                        {garment ? displayName(garment) : 'A piece'} <Icon name="close" size={12} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <div className="card hero">
            {current && pieces ? (
              <>
                <div className="hero-pieces">
                  {pieces.map((garment, i) => {
                    const isLocked = !!garment && planning.locks.some((lock) => lock.id === garment.id);
                    return (
                      <div key={garment?.id ?? i} className="piece-wrap">
                        <GarmentImage garment={garment} large />
                        {garment && !isChosen && (
                          <button className={isLocked ? 'lock-toggle on' : 'lock-toggle'} aria-pressed={isLocked}
                            aria-label={isLocked ? `Unlock ${displayName(garment)}` : `Lock in ${displayName(garment)}`}
                            title={isLocked ? 'Unlock' : 'Lock in: every outfit wears this'} disabled={planning.busy}
                            onClick={() => (isLocked ? planning.unlock(garment.id) : planning.lock(garment))}>
                            <Icon name="lock" size={16} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="small muted">{pieces.filter((g) => !!g).map((g) => displayName(g!)).join(' · ')}</p>
                {planning.plan?.why[current.id] && <p className="small">{planning.plan.why[current.id]}</p>}
                {count > 1 && <p className="outfit-count" aria-live="polite">Outfit {Math.min(index, count - 1) + 1} of {count}</p>}
                <div className="actions">
                  <button className="round big-round" aria-label="Previous outfit" title="Previous outfit (←)" onClick={() => step(-1)} disabled={count < 2}>
                    <Icon name="left" size={22} />
                  </button>
                  {isChosen ? (
                    <button className="button big-button wearing" onClick={() => void act(() => undoChoice(today))} disabled={busy}>
                      <Icon name="check" size={20} />Wearing this · Undo
                    </button>
                  ) : (
                    <button className="button big-button" onClick={() => void wear()} disabled={busy}>
                      <Icon name="check" size={20} />{busy ? 'Saving…' : chosen ? 'Wear this instead' : 'Wear this'}
                    </button>
                  )}
                  <button className="round big-round" aria-label="Next outfit" title="Next outfit (→)" onClick={() => step(1)} disabled={count < 2}>
                    <Icon name="right" size={22} />
                  </button>
                </div>
                {isChosen && <ShareWithFriends date={today} weather={weather.weather} />}
                <p className="keys small muted"><span><kbd>←</kbd> previous</span><span><kbd>Space</kbd> wear this</span><span><kbd>→</kbd> next</span><span><kbd>X</kbd> not for me</span></p>
                {failed && <p className="error small">That didn't save. Check your connection and try again.</p>}
                {!chosen && (
                  <div className="actions-row">
                    {!isChosen && (
                      <button className="button ghost small-button" onClick={() => void reject()} disabled={busy} title="Not for me (X)">
                        <Icon name="close" size={14} />Not for me
                      </button>
                    )}
                    <button className="button ghost small-button" onClick={planning.showOthers} disabled={busy || planning.busy || !weather.weather}>
                      {planning.busy ? 'Making outfits…' : 'Show others'}
                    </button>
                    {planning.outdated && (
                      <>
                        <span className="small muted">The weather changed since these were made.</span>
                        <button className="link small" onClick={planning.startAgain} disabled={planning.busy}>New outfits</button>
                      </>
                    )}
                  </div>
                )}
                {planning.failed && <p className="error small">Couldn't make new outfits. Check your connection and try again.</p>}
                {planning.plan?.problem && !chosen && <p className="small muted">{problemText(planning.plan.problem, count)}</p>}
                <p className="small muted">Your phone picks it up the next time it syncs.</p>
              </>
            ) : (
              <div className="empty">
                {chosen ? (
                  <h2>Nothing else for today</h2>
                ) : planning.busy || (weather.weather && !planning.plan && !planning.failed) ? (
                  <><h2>Making today's outfits…</h2><p className="muted">Picking from your wardrobe for today's weather.</p></>
                ) : !weather.weather ? (
                  <><h2>What's the weather?</h2><p className="muted">Pick where you are in the Weather card, so outfits suit the day.</p></>
                ) : planning.plan?.problem?.kind === 'missing' ? (
                  <>
                    <h2>Almost an outfit</h2>
                    {planning.occasionsOn && planning.occasion ? (
                      <>
                        <p className="muted">You need {listOf(planning.plan.problem.needs.map((need) => NEED_WORDS[need] ?? need))} tagged {OCCASION_LABELS[planning.occasion]}. Tag pieces on your phone, or use All.</p>
                        <button className="button" onClick={() => planning.setOccasion(null)}>Use All</button>
                      </>
                    ) : (
                      <>
                        <p className="muted">Add {listOf(planning.plan.problem.needs.map((need) => NEED_WORDS[need] ?? need))} that you can wear today.</p>
                        <Link href="/wardrobe/add" className="button">Add a piece</Link>
                      </>
                    )}
                  </>
                ) : planning.failed ? (
                  <><h2>Couldn't make outfits</h2><p className="muted">Check your connection and try again.</p>
                    <button className="button" onClick={planning.showOthers}>Try again</button></>
                ) : (
                  <><h2>Nothing new for today</h2><p className="muted">{planning.plan?.problem ? problemText(planning.plan.problem, 0) : 'You have seen every combination that fits the weather.'}</p></>
                )}
              </div>
            )}
          </div>
          {count > 1 && (
            <div className="stack-s">
              <h2 className="title-s">All of today's fits</h2>
              <div className="next-fits">
                {suggestions.map((outfit, i) => (
                  <button key={outfit.id} className={`card next-fit${current?.id === outfit.id ? ' selected' : ''}`} onClick={() => setIndex(i)}
                    aria-label={`Fit ${i + 1}${outfit.outcome === 'chosen' ? ', wearing' : ''}`} aria-pressed={current?.id === outfit.id}>
                    {sortItems(outfit.items).slice(0, 4).map((item) => <GarmentImage key={item.garmentId} garment={closet.garments.get(item.garmentId)} />)}
                    {outfit.outcome === 'chosen' && <span className="badge corner">Wearing</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="side">
          <WeatherCard state={weather} />

          <section className="card stack-s">
            <h2 className="title-s">Yesterday</h2>
            {before ? (
              <>
                <div className="outfit-strip">{before.garments.map((garment, i) => <GarmentImage key={garment?.id ?? i} garment={garment} />)}</div>
                {rating ? (
                  <RateForm day={before} onDone={(changed) => { setRating(false); if (changed) reload(); }} />
                ) : (
                  <div className="actions-row">
                    <span className="small muted">{before.rating ? `Rated ${stars(scoreOf(before.rating))}` : 'Not rated yet.'}</span>
                    <button className="link small" onClick={() => setRating(true)}>{before.rating ? 'Change' : 'Rate it'}</button>
                  </div>
                )}
              </>
            ) : <p className="small muted">No outfit logged.</p>}
          </section>

          <section className="card stack-s">
            <h2 className="title-s">This week</h2>
            <div className="week">
              {week.map((day) => (
                <div key={day.date} className="week-day">
                  <span className="small muted">{day.label}</span>
                  <span className={`week-box${closet.wears.has(day.date) ? ' on' : ''}${day.date === today ? ' today' : ''}`} />
                </div>
              ))}
            </div>
          </section>

          <section className="card stack-s">
            <div className="card-head">
              <h2 className="title-s">Shared by friends</h2>
              <Link href="/friends" className="link small">See all</Link>
            </div>
            {shared === undefined && <p className="small muted">Loading…</p>}
            {shared?.length === 0 && <p className="small muted">No fit checks from friends yet.</p>}
            {shared?.map((post) => (
              <Link key={post.id} href={`/friends/${post.id}`} className="person">
                <Avatar person={post} size={32} />
                <span className="grow">{nameOf(post)}</span>
                <span className="small muted">{post.date === today ? 'Today' : longDate(post.date)}</span>
              </Link>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
