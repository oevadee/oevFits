import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { CATEGORY_INFO } from '@/wardrobe/categories';

import { useSignedUrls } from '../cloud/images';
import {
  type Activity, addComment, answerRequest, requestFriend, searchAccounts, type SearchHit, type Comment, COMMENT_MAX, fetchActivity, fetchComments, fetchFeed, fetchFriends,
  type Friend, markActivitySeen, nameOf, type Post, sentenceOf, setHeart,
} from '../cloud/social';
import { Avatar } from '../ui/Avatar';
import { Icon } from '../ui/icons';
import { ago } from '../format';
import { longDate, sortItems } from './days';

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

function Comments({ post, onCount }: { post: Post; onCount: (count: number) => void }) {
  const [comments, setComments] = useState<Comment[] | undefined>(undefined);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => fetchComments(post.id).then((list) => { setComments(list); onCount(list.length); }, () => setComments([])), [post.id, onCount]);
  useEffect(() => void load(), [load]);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await addComment(post.id, body);
      setBody('');
      await load();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="comments">
      {comments === undefined && <p className="small muted">Loading…</p>}
      {comments?.map((comment) => (
        <div key={comment.id} className="comment">
          <Avatar person={comment} size={26} />
          <p className="small"><strong>{nameOf(comment)}</strong> {comment.body}</p>
        </div>
      ))}
      <form className="comment-form" onSubmit={send}>
        <label className="sr-only" htmlFor={`c-${post.id}`}>Add a comment</label>
        <input id={`c-${post.id}`} value={body} maxLength={COMMENT_MAX} placeholder="Add a comment" onChange={(event) => setBody(event.target.value)} />
        <button className="button small-button" disabled={busy || !body.trim()}>Send</button>
      </form>
    </div>
  );
}

function PostCard({ post }: { post: Post }) {
  const [hearts, setHearts] = useState({ count: post.hearts, on: post.hearted });
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState(post.comments);
  const items = sortItems(post.items);
  const urlOf = useSignedUrls('posts', [...items.map((item) => item.path), post.photoPath]);

  const toggle = () => {
    const on = !hearts.on;
    setHearts({ count: hearts.count + (on ? 1 : -1), on });
    setHeart(post.id, on).then((count) => setHearts({ count, on }), () => setHearts(hearts));
  };

  return (
    <article className="card post">
      <header className="post-head">
        <Avatar person={post} />
        <div className="grow">
          <strong>{post.mine ? 'You' : nameOf(post)}</strong>
          <span className="small muted">{longDate(post.date)}{post.weather ? ` · ${Math.round(post.weather.feelsDay)}° ${post.weather.text}` : ''}</span>
        </div>
        <span className="badge">Shared fit check</span>
      </header>
      <div className="post-items" style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(items.length + (post.photoPath ? 1 : 0), 3), 4)}, minmax(0, 1fr))` }}>
        {post.photoPath && <div className="garment photo">{urlOf(post.photoPath) && <img src={urlOf(post.photoPath)} alt={`${nameOf(post)} wearing it`} />}</div>}
        {items.map((item) => (
          <div key={item.path} className="garment">
            {urlOf(item.path) ? <img src={urlOf(item.path)} alt={CATEGORY_INFO[item.category].label} loading="lazy" /> : null}
          </div>
        ))}
      </div>
      <div className="post-actions">
        <button className={hearts.on ? 'pill-button on' : 'pill-button'} onClick={toggle} aria-pressed={hearts.on} aria-label={`Heart, ${hearts.count}`}>
          <Icon name="heart" size={16} fill={hearts.on ? 'currentColor' : 'none'} />{hearts.count}
        </button>
        <button className="pill-button" onClick={() => setOpen(!open)} aria-expanded={open}>
          <Icon name="comment" size={16} />{comments === 1 ? '1 comment' : `${comments} comments`}
        </button>
      </div>
      {open && <Comments post={post} onCount={setComments} />}
    </article>
  );
}

export function Friends() {
  const feed = useAsync(useCallback(() => fetchFeed(), []));
  const activity = useAsync(useCallback(() => fetchActivity(), []));
  const friends = useAsync(useCallback(() => fetchFriends(), []));
  useEffect(() => void markActivitySeen().catch(() => undefined), []);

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
        <section className="feed" aria-label="Shared fit checks">
          {feed.error && <p className="error">Couldn't load fit checks. <button className="link" onClick={feed.reload}>Retry</button></p>}
          {!feed.data && !feed.error && <p className="muted">Loading…</p>}
          {feed.data?.length === 0 && (
            <div className="card empty">
              <h2>No fit checks yet</h2>
              <p className="muted">When you or your friends share an outfit from the iPhone app, it shows up here.</p>
            </div>
          )}
          {feed.data?.map((post) => <PostCard key={post.id} post={post} />)}
        </section>

        <aside className="side">
          <section className="card stack-s">
            <h2 className="title-s">Activity</h2>
            {activity.data?.length === 0 && <p className="small muted">Nothing new.</p>}
            {activity.data?.slice(0, 12).map((item, index) => (
              <div key={`${item.kind}-${item.at}-${index}`} className="activity">
                <Avatar person={item.actor} size={30} />
                <div className="grow">
                  <p className="small">{sentenceOf(item)}</p>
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
