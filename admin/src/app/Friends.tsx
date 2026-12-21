import { useCallback, useEffect, useState } from 'react';

import {
  type Activity, answerRequest, FEED_PAGE, fetchActivity, fetchFeed, fetchFriends, type Friend, markActivitySeen, nameOf, requestFriend,
  searchAccounts, type SearchHit, sentenceOf,
} from '../cloud/social';
import { Link } from '../router';
import { PostCard } from '../social/PostCard';
import { Avatar } from '../ui/Avatar';
import { Icon } from '../ui/icons';
import { ago } from '../format';

function useAsync<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState(false);
  const reload = useCallback(() => {
    setError(false);
    load().then(setData, () => setError(true));
  }, [load]);
  useEffect(reload, [reload]);
  return { data, error, reload, setData };
}

export function Friends() {
  const feed = useAsync(useCallback(() => fetchFeed(), []));
  const activity = useAsync(useCallback(() => fetchActivity(), []));
  const friends = useAsync(useCallback(() => fetchFriends(), []));
  useEffect(() => void markActivitySeen().catch(() => undefined), []);

  const [ended, setEnded] = useState(false);
  const [more, setMore] = useState<'idle' | 'busy' | 'failed'>('idle');
  const loadMore = async () => {
    const last = feed.data?.at(-1);
    if (!last) return;
    setMore('busy');
    try {
      const next = await fetchFeed(last.createdAt);
      feed.setData((posts = []) => [...posts, ...next.filter(({ id }) => !posts.some((post) => post.id === id))]);
      setEnded(next.length < FEED_PAGE);
      setMore('idle');
    } catch {
      setMore('failed');
    }
  };

  const answer = async (item: Activity, accept: boolean) => {
    await answerRequest(item.actor.userId, accept).catch(() => undefined);
    activity.reload();
    friends.reload();
    feed.reload();
  };
  const accepted = (friends.data ?? []).filter((friend: Friend) => friend.state === 'friend');

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{accepted.length} {accepted.length === 1 ? 'friend' : 'friends'}</span>
          <h1>Friends</h1>
        </div>
      </header>
      <p className="privacy"><Icon name="lock" size={16} />Wardrobes and outfits stay private. You only see the fit checks your friends chose to share.</p>

      <div className="row">
        <div className="feed-col">
          <section className="feed" aria-label="Shared fit checks">
            {feed.error && <p className="error">Couldn't load fit checks. <button className="link" onClick={feed.reload}>Retry</button></p>}
            {!feed.data && !feed.error && <p className="muted">Loading…</p>}
            {feed.data?.length === 0 && (
              <div className="card empty">
                <h2>No fit checks yet</h2>
                <p className="muted">When you or your friends share an outfit, it shows up here. Wear one on Today, then share it.</p>
              </div>
            )}
            {feed.data?.map((post) => <PostCard key={post.id} post={post} />)}
          </section>
          {(feed.data?.length ?? 0) >= FEED_PAGE && !ended && (
            <button className="button ghost" onClick={() => void loadMore()} disabled={more === 'busy'}>{more === 'busy' ? 'Loading…' : 'Show older'}</button>
          )}
          {more === 'failed' && <p className="small error">Couldn't load more. Try again.</p>}
        </div>

        <aside className="side">
          <section className="card stack-s">
            <h2 className="title-s">Activity</h2>
            {activity.data?.length === 0 && <p className="small muted">Nothing new.</p>}
            {activity.data?.slice(0, 12).map((item, index) => (
              <div key={`${item.kind}-${item.at}-${index}`} className="activity">
                <Avatar person={item.actor} size={30} />
                <div className="grow">
                  <p className="small">{item.postId ? <Link href={`/friends/${item.postId}`} className="plain-link">{sentenceOf(item)}</Link> : sentenceOf(item)}</p>
                  <span className="small muted">{ago(item.at)}</span>
                  {item.kind === 'request' && (
                    <div className="request-actions">
                      <button className="button small-button" onClick={() => void answer(item, true)}>Accept</button>
                      <button className="button ghost small-button" onClick={() => void answer(item, false)}>Decline</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </section>
          <section className="card stack-s">
            <h2 className="title-s">Your friends</h2>
            <FindFriends onChange={friends.reload} />
            {friends.data?.length === 0 && <p className="small muted">No friends yet. Search for their username above.</p>}
            {friends.data?.map((friend) => (
              <div key={friend.userId} className="person">
                <Avatar person={friend} size={32} />
                <span className="grow">{nameOf(friend)}</span>
                <span className="small muted">{friend.state === 'friend' ? `@${friend.username}` : friend.state === 'sent' ? 'Request sent' : 'Wants to be friends'}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}

/** Search by username (from 3 letters, like the app) and send a request or accept one. */
function FindFriends({ onChange }: { onChange: () => void }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const typed = query.trim().replace(/^@+/, '');
    if (typed.length < 3) {
      setHits(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      searchAccounts(typed).then((found) => live && setHits(found), () => live && setFailed(true));
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);

  const add = async (hit: SearchHit) => {
    setBusy(hit.userId);
    setFailed(false);
    try {
      const result = hit.relation === 'received' ? (await answerRequest(hit.userId, true), 'friend' as const) : await requestFriend(hit.userId);
      if (result === 'unknown') throw new Error('unknown');
      setHits((list) => list?.map((item) => (item.userId === hit.userId ? { ...item, relation: result } : item)) ?? null);
      onChange();
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="stack-s">
      <input type="search" placeholder="Find friends by username" value={query} onChange={(event) => { setQuery(event.target.value); setFailed(false); }} />
      {hits?.length === 0 && <p className="small muted">Nobody with that username.</p>}
      {hits?.map((hit) => (
        <div key={hit.userId} className="person">
          <Avatar person={hit} size={32} />
          <span className="grow">{nameOf(hit)} <span className="small muted">@{hit.username}</span></span>
          {hit.relation === 'friend' && <span className="small muted">Friends</span>}
          {hit.relation === 'sent' && <span className="small muted">Request sent</span>}
          {(hit.relation === 'none' || hit.relation === 'received') && (
            <button className="button small-button" disabled={busy === hit.userId} onClick={() => void add(hit)}>
              {hit.relation === 'received' ? 'Accept' : 'Add'}
            </button>
          )}
        </div>
      ))}
      {failed && <p className="small error">That did not work. Try again.</p>}
    </div>
  );
}
