import { Button, Chip, EmptyState, Loading } from 'oev-design-system/web';
import { useState } from 'react';

import { decideRequest, fetchRequests, type CategoryRequest, type RequestStatus } from './api';
import { ago } from '../format';
import { Failed, Problem } from '../ui/Problem';
import { useLoad } from '../useLoad';

type Filter = RequestStatus | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Waiting' },
  { id: 'approved', label: 'Approved' },
  { id: 'denied', label: 'Denied' },
  { id: 'all', label: 'All' },
];

export function Requests() {
  const { data: requests, error, reload, setData } = useLoad(fetchRequests);
  const [filter, setFilter] = useState<Filter>('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const decide = async (request: CategoryRequest, status: RequestStatus) => {
    setBusy(request.id);
    setFailed(null);
    try {
      await decideRequest(request.id, status);
      const decidedAt = status === 'pending' ? null : new Date().toISOString();
      setData((list) => list?.map((item) => (item.id === request.id ? { ...item, status, decided_at: decidedAt } : item)));
    } catch {
      setFailed(request.id);
    } finally {
      setBusy(null);
    }
  };

  if (error) return <Failed title="The requests could not be loaded" onRetry={reload} />;
  if (!requests) return <Loading />;

  const count = (id: Filter) => (id === 'all' ? requests.length : requests.filter((item) => item.status === id).length);
  const shown = filter === 'all' ? requests : requests.filter((item) => item.status === filter);

  return (
    <div className="stack">
      <div className="chips" role="group" aria-label="Show">
        {FILTERS.map((item) => (
          <Chip key={item.id} label={item.label} count={count(item.id)} selected={item.id === filter} onPress={() => setFilter(item.id)} />
        ))}
      </div>
      {shown.length === 0 && <EmptyState title={filter === 'pending' ? 'No requests waiting' : 'No requests here'} body="People ask for a category in their settings." />}
      <div className="list">
        {shown.map((request) => (
          <div className="oev-card request" key={request.id}>
            <div className="request-main">
              <div className="request-name">
                {request.name}
                {request.same_name > 1 && <Chip label={`${request.same_name} asked`} />}
                {request.status !== 'pending' && <Chip label={request.status === 'approved' ? 'Approved' : 'Denied'} selected={request.status === 'approved'} />}
              </div>
              {request.note && <p className="request-note">“{request.note}”</p>}
              <div className="muted small">
                {request.username ? `@${request.username}` : request.email ?? 'Someone'} · {ago(request.created_at)}
              </div>
              {failed === request.id && <Problem text="That was not saved. Try again." />}
            </div>
            <div className="request-actions">
              {request.status === 'pending' ? (
                <>
                  <Button variant="soft" label="Approve" disabled={busy === request.id} onPress={() => void decide(request, 'approved')} />
                  <Button variant="secondary" label="Deny" disabled={busy === request.id} onPress={() => void decide(request, 'denied')} />
                </>
              ) : (
                <Button variant="quiet" small label="Undo" disabled={busy === request.id} onPress={() => void decide(request, 'pending')} />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
