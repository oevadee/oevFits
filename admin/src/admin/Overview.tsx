import { Loading } from 'oev-design-system/web';

import { fetchStats } from './api';
import { CategoryBars, WeeklyBars } from './Charts';
import { Link } from '../router';
import { Failed } from '../ui/Problem';
import { useLoad } from '../useLoad';

function Tile({ label, value, detail, href }: { label: string; value: number; detail?: string; href?: string }) {
  const body = (
    <>
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value.toLocaleString()}</div>
      {detail && <div className="tile-detail muted">{detail}</div>}
    </>
  );
  return href ? <Link className="oev-card tile" href={href}>{body}</Link> : <div className="oev-card tile">{body}</div>;
}

export function Overview() {
  const { data: stats, error, reload } = useLoad(fetchStats);
  if (error) return <Failed title="The numbers could not be loaded" onRetry={reload} />;
  if (!stats) return <Loading />;
  return (
    <div className="stack">
      <div className="tiles">
        <Tile label="Users" value={stats.users} detail={`+${stats.new_7d} this week, +${stats.new_30d} in 30 days`} href="/admin/users" />
        <Tile label="Active this week" value={stats.active_7d} detail={`${stats.active_30d} in the last 30 days`} />
        <Tile label="Garments" value={stats.garments} detail={stats.users ? `${Math.round(stats.garments / stats.users)} per person` : undefined} />
        <Tile label="Days dressed" value={stats.days_worn} detail={`${stats.ratings} rated`} />
        <Tile label="Requests waiting" value={stats.pending_requests} href="/admin/requests" />
        <Tile label="Friendships" value={stats.friendships} detail={`${stats.posts} fit checks posted`} />
      </div>
      <p className="muted small">Active means they logged what they wore that week. Outfits, clothes and photos stay private: this page only sees counts.</p>
      <div className="grid2">
        <WeeklyBars title="Sign-ups per week" weeks={stats.signups} unit="Sign-ups" />
        <WeeklyBars title="Active people per week" weeks={stats.active_weekly} unit="People" />
      </div>
      <CategoryBars categories={stats.categories} />
    </div>
  );
}
