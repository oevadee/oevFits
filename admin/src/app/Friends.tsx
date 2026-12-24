import { Button, Card, EmptyState, Loading, TextField } from 'oev-design-system/web';
import { useCallback, useEffect, useState } from 'react';

import {
  type Activity, answerRequest, FEED_PAGE, fetchActivity, fetchFeed, fetchFriends, type Friend, markActivitySeen, nameOf, type Person, removeFriend, requestFriend,
  searchAccounts, type SearchHit, sentenceOf,
} from '../cloud/social';
import { Link, navigate } from '../router';
import { PostCard } from '../social/PostCard';
import { Avatar } from '../ui/Avatar';
import { Confirm } from '../ui/Confirm';
import { Icon } from '../ui/icons';
import { Failed, Problem } from '../ui/Problem';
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

  /** Whose row is being changed, and whether the last change failed. */
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Goes up when a friendship changes outside the search, so that its results ask again.
  const [version, setVersion] = useState(0);
  const change = async (person: Person, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(person.userId);
    setFailed(false);
    await action().catch(() => setFailed(true));
    setBusy(null);
    setVersion((value) => value + 1);
    setEnded(false);
    activity.reload();
    friends.reload();
    feed.reload();
  };
  const answer = (person: Person, accept: boolean) => change(person, () => answerRequest(person.userId, accept));
  const accepted = (friends.data ?? []).filter((friend: Friend) => friend.state === 'friend');

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{friends.data ? `${accepted.length} ${accepted.length === 1 ? 'friend' : 'friends'}` : 'You and your friends'}</span>
          <h1>Friends</h1>
        </div>
      </header>
      <p className="privacy"><Icon name="lock" size={16} />Wardrobes and outfits stay private. You only see the fit checks your friends chose to share.</p>

      <div className="row">
        <div className="feed-col">
          <section className="feed" aria-label="Shared fit checks">
            {feed.error && !feed.data && <Failed title="Fit checks could not be loaded" onRetry={feed.reload} />}
            {!feed.data && !feed.error && <Loading />}
            {feed.data?.length === 0 && (
              <Card className="wide">
                <EmptyState title="No fit checks yet" body="When you or your friends share an outfit, it shows up here. Wear one on Today, then share it."
                  action={{ label: 'Go to Today', onPress: () => navigate('/') }} />
              </Card>
            )}
            {feed.data?.map((post) => <PostCard key={post.id} post={post} />)}
          </section>
          {(feed.data?.length ?? 0) >= FEED_PAGE && !ended && (
            <Button variant="secondary" label="Show older" loading={more === 'busy'} onPress={() => void loadMore()} />
          )}
          {more === 'failed' && <Problem text="Older ones could not be loaded. Try again." />}
        </div>

        <aside className="side">
          <Card title="Activity">
            {!activity.data && (activity.error ? <Problem text="Activity could not be loaded." onRetry={activity.reload} /> : <Loading />)}
            {activity.data?.length === 0 && <p className="small muted">Nothing new.</p>}
            {activity.data?.slice(0, 12).map((item, index) => (
              <div key={`${item.kind}-${item.at}-${index}`} className="activity">
                <Avatar person={item.actor} size={30} />
                <div className="grow">
                  <p className="small">{item.postId ? <Link href={`/friends/${item.postId}`} className="plain-link">{sentenceOf(item)}</Link> : sentenceOf(item)}</p>
                  <span className="small muted">{ago(item.at)}</span>
                  {item.kind === 'request' && (
                    <div className="request-actions">
                      <Button variant="soft" small label="Accept" disabled={busy !== null} onPress={() => void answer(item.actor, true)} />
                      <Button variant="secondary" small label="Decline" disabled={busy !== null} onPress={() => void answer(item.actor, false)} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </Card>
          <Card title="Your friends">
            <FindFriends onChange={friends.reload} version={version} />
            {failed && <Problem text="That did not work. Try again." />}
            {!friends.data && (friends.error ? <Problem text="Your friends could not be loaded." onRetry={friends.reload} /> : <Loading />)}
            {friends.data?.length === 0 && <p className="small muted">No friends yet. Search for their username above.</p>}
            {friends.data?.map((friend) => (
              <div key={friend.userId} className="person friend">
                <Avatar person={friend} size={32} />
                <span className="grow">
                  {nameOf(friend)}{' '}
                  <span className="small muted">
                    {friend.state === 'friend' ? `@${friend.username}` : friend.state === 'sent' ? 'Request sent' : 'Wants to be friends'}
                  </span>
                </span>
                {friend.state === 'friend' && (
                  <Confirm label="Remove" about={`Remove ${nameOf(friend)}`} title={`Remove ${nameOf(friend)}?`} message={`You stop seeing each other’s fit checks. They are not told.`} yes="Remove"
                    disabled={busy !== null} onConfirm={() => void change(friend, () => removeFriend(friend.userId))} />
                )}
                {friend.state === 'sent' && (
                  <Button variant="quiet" small label="Cancel" aria-label={`Cancel the request to ${nameOf(friend)}`} disabled={busy !== null}
                    onPress={() => void change(friend, () => removeFriend(friend.userId))} />
                )}
                {friend.state === 'received' && (
                  <div className="request-actions">
                    <Button variant="soft" small label="Accept" disabled={busy !== null} onPress={() => void answer(friend, true)} />
                    <Button variant="secondary" small label="Decline" disabled={busy !== null} onPress={() => void answer(friend, false)} />
                  </div>
                )}
              </div>
            ))}
          </Card>
        </aside>
      </div>
    </div>
  );
}

/** Search by username (from 3 letters, like the app) and send a request or accept one. */
function FindFriends({ onChange, version }: { onChange: () => void; version: number }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const typed = query.trim().replace(/^@+/, '');
    if (typed.length < 3) {
      setHits(null);
      setSearching(false);
      return;
    }
    let live = true;
    setSearching(true);
    const timer = setTimeout(() => {
      searchAccounts(typed).then((found) => live && setHits(found), () => live && setFailed(true)).finally(() => live && setSearching(false));
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [query, version]);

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
      <TextField type="search" aria-label="Find friends by username" placeholder="Find friends by username" value={query}
        onChangeText={(text) => { setQuery(text); setFailed(false); }} />
      {searching && !hits?.length && <Loading label="Searching…" />}
      {!searching && !failed && hits?.length === 0 && <p className="small muted">Nobody with that username.</p>}
      {hits?.map((hit) => (
        <div key={hit.userId} className="person">
          <Avatar person={hit} size={32} />
          <span className="grow">{nameOf(hit)} <span className="small muted">@{hit.username}</span></span>
          {hit.relation === 'friend' && <span className="small muted">Friends</span>}
          {hit.relation === 'sent' && <span className="small muted">Request sent</span>}
          {(hit.relation === 'none' || hit.relation === 'received') && (
            <Button variant="soft" small label={hit.relation === 'received' ? 'Accept' : 'Add'} aria-label={`${hit.relation === 'received' ? 'Accept' : 'Add'} ${nameOf(hit)}`}
              loading={busy === hit.userId} onPress={() => void add(hit)} />
          )}
        </div>
      ))}
      {failed && <Problem text="That did not work. Try again." />}
    </div>
  );
}
