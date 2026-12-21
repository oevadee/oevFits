import { useEffect, useMemo, useState } from 'react';

import { displayName } from '@/wardrobe/categories';

import { dayOf as isoDay, scoreOf } from '../cloud/closet';
import { fetchFeed, nameOf, type Post } from '../cloud/social';
import { useCloset } from '../closet';
import { Link } from '../router';
import { Avatar } from '../ui/Avatar';
import { GarmentImage } from '../ui/GarmentImage';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { dayOf, longDate, sortItems, stars } from './days';

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

export function Today() {
  const { closet } = useCloset();
  const [shared, setShared] = useState<Post[] | undefined>(undefined);
  useEffect(() => {
    fetchFeed().then((posts) => setShared(posts.filter((post) => !post.mine).slice(0, 4)), () => setShared([]));
  }, []);

  const today = isoDay(new Date());
  const yesterday = isoDay(new Date(Date.now() - 86_400_000));
  const suggestions = useMemo(() => (closet
    ? [...closet.outfits.values()].filter((outfit) => outfit.date === today && outfit.outcome !== 'rejected').sort((a, b) => a.position - b.position)
    : []), [closet, today]);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + i);
    return { date: isoDay(day), label: WEEKDAY.format(day) };
  }), []);

  if (!closet) return <Loading />;
  const worn = dayOf(closet, today);
  const before = dayOf(closet, yesterday);
  const [first, ...others] = suggestions;
  const main = worn?.garments ?? (first ? sortItems(first.items).map((item) => closet.garments.get(item.garmentId)) : undefined);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{longDate(today)}</span>
          <h1>{worn ? 'Wearing today' : "Today's fit"}</h1>
        </div>
      </header>

      <div className="row">
        <section className="main-col" aria-label="Today's outfit">
          <div className="card hero">
            {main ? (
              <>
                <div className="hero-pieces">
                  {main.map((garment, i) => <GarmentImage key={garment?.id ?? i} garment={garment} large />)}
                </div>
                <p className="small muted">{main.filter((g) => !!g).map((g) => displayName(g!)).join(' · ')}</p>
                {worn ? (
                  <p className="status-line"><Icon name="today" size={18} />You picked this one. Rate it tomorrow on your phone.</p>
                ) : (
                  <p className="status-line"><Icon name="phone" size={18} />Your phone's pick for today. Choose it with Wear this in the iPhone app.</p>
                )}
              </>
            ) : (
              <div className="empty">
                <h2>Nothing planned yet</h2>
                <p className="muted">Open the iPhone app to get today's suggestions. They show up here once it has synced.</p>
              </div>
            )}
          </div>
          {!worn && others.length > 0 && (
            <div className="stack-s">
              <h2 className="title-s">Also suggested</h2>
              <div className="next-fits">
                {others.slice(0, 3).map((outfit) => (
                  <div key={outfit.id} className="card next-fit">
                    {sortItems(outfit.items).slice(0, 4).map((item) => <GarmentImage key={item.garmentId} garment={closet.garments.get(item.garmentId)} />)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="side">
          <section className="card stack-s">
            <h2 className="title-s">Yesterday</h2>
            {before ? (
              <>
                <div className="outfit-strip">{before.garments.map((garment, i) => <GarmentImage key={garment?.id ?? i} garment={garment} />)}</div>
                <p className="small muted">{before.rating ? `Rated ${stars(scoreOf(before.rating))}` : 'Not rated yet. Rate it in the iPhone app.'}</p>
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
              <div key={post.id} className="person">
                <Avatar person={post} size={32} />
                <span className="grow">{nameOf(post)}</span>
                <span className="small muted">{post.date === today ? 'Today' : longDate(post.date)}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
