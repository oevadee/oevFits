import { Button, Card, EmptyState, IconButton } from 'oev-design-system/web';
import { useMemo, useState } from 'react';

import { displayName } from '@/wardrobe/categories';

import { type Closet, dayOf as isoDay, scoreOf } from '../cloud/closet';
import { useCloset } from '../closet';
import { navigate } from '../router';
import { ShareWithFriends } from '../social/ShareWithFriends';
import { GarmentImage } from '../ui/GarmentImage';
import { Icon } from '../ui/icons';
import { ClosetLoading } from '../ui/ClosetLoading';
import { dayOf, longDate, stars } from './days';
import { RateForm } from './RateForm';

const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WARMTH = { cold: 'Too cold', right: 'Just right', hot: 'Too warm' } as const;

/** Days in a row with an outfit, up to today (or yesterday, while today is still open). */
function streakOf(closet: Closet): number {
  const day = new Date();
  if (!closet.wears.has(isoDay(day))) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (closet.wears.has(isoDay(day))) {
    streak += 1;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

/** The last 53 weeks, Monday first, for the year at a glance. */
function yearCells(closet: Closet): { date: string; level: number }[] {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 52 * 7 - ((start.getDay() + 6) % 7));
  const cells: { date: string; level: number }[] = [];
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    const date = isoDay(day);
    const wear = closet.wears.get(date);
    const rating = wear && closet.ratings.get(wear.id);
    cells.push({ date, level: !wear ? 0 : !rating ? 2 : Math.max(1, Math.min(4, Math.round(scoreOf(rating)) - 1)) });
  }
  return cells;
}

export function History() {
  const { closet, reload } = useCloset();
  const [rating, setRating] = useState(false);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const today = isoDay(new Date());

  const month = useMemo(() => {
    const first = new Date();
    first.setDate(1);
    first.setMonth(first.getMonth() + offset);
    const days: (string | null)[] = Array.from({ length: (first.getDay() + 6) % 7 }, () => null);
    for (const day = new Date(first); day.getMonth() === first.getMonth(); day.setDate(day.getDate() + 1)) days.push(isoDay(day));
    while (days.length % 7) days.push(null);
    return { label: MONTH.format(first), days };
  }, [offset]);

  const summary = useMemo(() => {
    if (!closet) return null;
    const dates = month.days.filter((date): date is string => !!date && date <= today);
    const worn = dates.map((date) => dayOf(closet, date)).filter((day) => !!day);
    const scores = worn.flatMap((day) => (day.rating ? [scoreOf(day.rating)] : []));
    const pieces = new Map<string, number>();
    for (const day of worn) for (const garment of day.garments) if (garment) pieces.set(garment.id, (pieces.get(garment.id) ?? 0) + 1);
    return {
      logged: worn.length,
      past: dates.length,
      rating: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null,
      pieces: pieces.size,
      top: [...pieces.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([id, count]) => ({ garment: closet.garments.get(id), count })),
      streak: streakOf(closet),
    };
  }, [closet, month, today]);
  const year = useMemo(() => (closet ? yearCells(closet) : []), [closet]);

  if (!closet || !summary) return <ClosetLoading />;
  const selected = picked ? dayOf(closet, picked) : undefined;
  const yearCount = year.filter((cell) => cell.level > 0).length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{summary.logged} of {summary.past} days logged</span>
          <h1>History</h1>
        </div>
        <div className="month-switch">
          <IconButton label="Previous month" icon={<Icon name="left" />} onPress={() => setOffset(offset - 1)} />
          <span className="month-label">{month.label}</span>
          <IconButton label="Next month" icon={<Icon name="right" />} disabled={offset >= 0} onPress={() => setOffset(offset + 1)} />
        </div>
      </header>

      {closet.wears.size === 0 && (
        <Card>
          <EmptyState title="No outfits yet" body="What you wear shows up here, day by day. Pick today’s outfit to start."
            action={{ label: 'Pick today’s outfit', onPress: () => navigate('/') }} />
        </Card>
      )}

      <div className="row">
        <Card className="calendar" aria-label={month.label}>
          <div className="cal-grid cal-head">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="cal-grid">
            {month.days.map((date, index) => {
              if (!date) return <span key={`blank-${index}`} />;
              const day = dayOf(closet, date);
              const future = date > today;
              const score = day?.rating ? scoreOf(day.rating) : null;
              return (
                <button key={date} className={`cal-day${future ? ' future' : ''}${date === today ? ' today' : ''}${day ? ' worn' : ''}${picked === date ? ' picked' : ''}`}
                  disabled={!day} onClick={() => { setPicked(date); setRating(false); }} aria-label={day ? `${longDate(date)}, worn` : longDate(date)}>
                  <span className="cal-num">{Number(date.slice(8))}</span>
                  {day && (
                    <>
                      <span className="cal-pieces">
                        {day.garments.slice(0, 4).map((garment, i) => <GarmentImage key={garment?.id ?? i} garment={garment} />)}
                      </span>
                      <span className="cal-bar"><span style={{ width: score === null ? 0 : `${(score / 5) * 100}%` }} /></span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        <aside className="side">
          {selected ? (
            <Card title={longDate(selected.date)} action={<IconButton size={32} label="Close" icon={<Icon name="close" size={16} />} onPress={() => setPicked(null)} />}>
              <div className="outfit-strip">
                {selected.garments.map((garment, i) => <GarmentImage key={garment?.id ?? i} garment={garment} />)}
              </div>
              <p className="small muted">{selected.garments.filter((g) => !!g).map((g) => displayName(g!)).join(', ')}</p>
              {rating ? (
                <RateForm key={selected.wearId} day={selected} onDone={(changed) => { setRating(false); if (changed) reload(); }} />
              ) : (
                <>
                  {selected.rating ? (
                    <p className="small">Rated {stars(scoreOf(selected.rating))} · {WARMTH[selected.rating.warmth]}{selected.rating.note && ` · “${selected.rating.note}”`}</p>
                  ) : <p className="small muted">Not rated</p>}
                  <Button className="start" variant="quiet" small label={selected.rating ? 'Change rating' : 'Rate this day'} onPress={() => setRating(true)} />
                </>
              )}
              <ShareWithFriends key={selected.date} date={selected.date} />
            </Card>
          ) : null}
          <div className="stats2">
            <div className="oev-card stat"><strong>{summary.streak}</strong><span>Day streak</span></div>
            <div className="oev-card stat"><strong>{summary.rating === null ? '-' : stars(summary.rating)}</strong><span>Avg rating</span></div>
            <div className="oev-card stat"><strong>{summary.pieces}</strong><span>Pieces worn</span></div>
            <div className="oev-card stat"><strong>{summary.logged}</strong><span>Fits logged</span></div>
          </div>
          {summary.top.length > 0 && (
            <Card title="Most worn this month">
              {summary.top.map(({ garment, count }, i) => (
                <div key={garment?.id ?? i} className="top-row">
                  <GarmentImage garment={garment} className="mini" />
                  <span className="grow">{garment ? displayName(garment) : 'Removed'}</span>
                  <span className="muted">{count}×</span>
                </div>
              ))}
            </Card>
          )}
        </aside>
      </div>

      <Card title="The last 12 months">
        <p className="small muted">{yearCount} {yearCount === 1 ? 'fit' : 'fits'} logged. A stronger colour means a better rating.</p>
        <div className="scroll-x" ref={showLatest}>
          <div className="heatmap">
            {year.map((cell) => <span key={cell.date} className={`heat l${cell.level}`} title={cell.date} />)}
          </div>
        </div>
      </Card>
    </div>
  );
}

/** A phone fits only part of the year: start at today, not at a year ago. */
const showLatest = (element: HTMLDivElement | null) => { if (element) element.scrollLeft = element.scrollWidth; };
