import { useState } from 'react';

import { decideRequest, fetchRequests, type CategoryRequest, type RequestStatus } from '../api';
import { ago } from '../format';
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

  if (error) return <p className="error">Couldn't load the requests. <button className="link" onClick={reload}>Retry</button></p>;
  if (!requests) return <p className="muted">Loading…</p>;

  const count = (id: Filter) => (id === 'all' ? requests.length : requests.filter((item) => item.status === id).length);
  const shown = filter === 'all' ? requests : requests.filter((item) => item.status === filter);

  return (
    <div className="stack">
      <div className="segmented">
        {FILTERS.map((item) => (
          <button key={item.id} className={item.id === filter ? 'seg active' : 'seg'} onClick={() => setFilter(item.id)}>
            {item.label} <span className="muted">{count(item.id)}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="muted">Nothing here.</p>}
      <div className="list">
        {shown.map((request) => (
          <div className="card request" key={request.id}>
            <div className="request-main">
              <div className="request-name">
                {request.name}
                {request.same_name > 1 && <span className="pill">{request.same_name} asked</span>}
                {request.status !== 'pending' && <span className={`pill ${request.status}`}>{request.status === 'approved' ? 'Approved' : 'Denied'}</span>}
              </div>
              {request.note && <p className="request-note">“{request.note}”</p>}
              <div className="muted small">
                {request.username ? `@${request.username}` : request.email ?? 'Someone'} · {ago(request.created_at)}
              </div>
              {failed === request.id && <p className="error small">That didn't save. Try again.</p>}
            </div>
            <div className="request-actions">
              {request.status === 'pending' ? (
                <>
                  <button className="button" disabled={busy === request.id} onClick={() => void decide(request, 'approved')}>Approve</button>
                  <button className="button ghost" disabled={busy === request.id} onClick={() => void decide(request, 'denied')}>Deny</button>
                </>
              ) : (
                <button className="link small" disabled={busy === request.id} onClick={() => void decide(request, 'pending')}>Undo</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
