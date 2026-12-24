import { Card, EmptyState, Loading, TextField } from 'oev-design-system/web';
import { useMemo, useState } from 'react';

import { fetchUsers, type User } from './api';
import { ago, formatDate } from '../format';
import { Failed } from '../ui/Problem';
import { useLoad } from '../useLoad';

type Sort = 'joined' | 'active' | 'garments';
const SORTS: Record<Sort, (a: User, b: User) => number> = {
  joined: (a, b) => b.joined_at.localeCompare(a.joined_at),
  active: (a, b) => (b.last_active ?? '').localeCompare(a.last_active ?? ''),
  garments: (a, b) => b.garments - a.garments,
};

export function Users() {
  const { data: users, error, reload } = useLoad(fetchUsers);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('joined');

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (users ?? [])
      .filter((user) => !needle || [user.email, user.username, user.display_name].some((value) => value?.toLowerCase().includes(needle)))
      .sort(SORTS[sort]);
  }, [users, query, sort]);

  if (error) return <Failed title="The users could not be loaded" onRetry={reload} />;
  if (!users) return <Loading />;

  return (
    <div className="stack">
      <div className="toolbar">
        <TextField className="search" type="search" aria-label="Search users" placeholder="Search by name, username or email" value={query} onChangeText={setQuery} />
        <select className="oev-input sort" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="joined">Newest first</option>
          <option value="active">Recently active</option>
          <option value="garments">Most garments</option>
        </select>
        <span className="muted">{shown.length} of {users.length}</span>
      </div>
      {shown.length === 0 ? (
        <Card>
          <EmptyState title="Nobody matches" body="No name, username or email has that in it." action={query ? { label: 'Clear the search', onPress: () => setQuery('') } : undefined} />
        </Card>
      ) : <Card className="flush scroll-x">
        <table className="table">
          <thead>
            <tr>
              <th>Person</th><th>Email</th><th>Joined</th><th>Last dressed</th><th>Last sign-in</th>
              <th className="num">Garments</th><th className="num">Days dressed</th><th className="num">Requests</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((user) => (
              <tr key={user.user_id}>
                <td>
                  <div>{user.display_name || <span className="muted">No name</span>}</div>
                  <div className="muted small">{user.username ? `@${user.username}` : 'no username yet'}</div>
                </td>
                <td>{user.email ?? '-'}</td>
                <td>{formatDate(user.joined_at)}</td>
                <td>{ago(user.last_active)}</td>
                <td>{ago(user.last_sign_in_at)}</td>
                <td className="num">{user.garments}</td>
                <td className="num">{user.days_worn}</td>
                <td className="num">{user.requests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>}
    </div>
  );
}
