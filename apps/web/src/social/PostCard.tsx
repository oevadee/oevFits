import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { Button, buttonClass, Loading, TextField } from 'oev-design-system/web';
import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { longDate, sortItems } from '../screens/days';
import { useSignedUrls } from '../cloud/images';
import { addComment, type Comment, COMMENT_MAX, deleteComment, fetchComments, nameOf, type Post, setHeart } from '../cloud/social';
import { Link } from '../router';
import { Avatar } from '../ui/Avatar';
import { Confirm } from '../ui/Confirm';
import { Icon } from '../ui/icons';
import { Problem } from '../ui/Problem';

function Comments({ post, onCount }: { post: Post; onCount: (count: number) => void }) {
  const [comments, setComments] = useState<Comment[] | undefined>(undefined);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    const list = await fetchComments(post.id);
    setComments(list);
    onCount(list.length);
  }, [post.id, onCount]);
  const start = useCallback(() => {
    setProblem(null);
    load().catch(() => setProblem("The comments could not be loaded."));
  }, [load]);
  useEffect(start, [start]);

  const change = async (action: () => Promise<unknown>, failed: string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch {
      setProblem(failed);
      setBusy(false);
      return;
    }
    // The change went through: only showing it can still fail.
    await load().catch(() => setProblem("The comments could not be loaded."));
    setBusy(false);
  };
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (body.trim()) void change(() => addComment(post.id, body).then(() => setBody('')), 'Your comment was not sent. Try again.');
  };

  return (
    <div className="comments">
      {comments === undefined && !problem && <Loading />}
      {comments?.length === 0 && <p className="small muted">No comments yet.</p>}
      {comments?.map((comment) => (
        <div key={comment.id} className="comment">
          <Avatar person={comment} size={26} />
          <p className="small grow"><strong>{nameOf(comment)}</strong> {comment.body}</p>
          {comment.canDelete && (
            <Confirm label="Delete" about="Delete this comment" title="Delete this comment?" yes="Delete" disabled={busy}
              onConfirm={() => void change(() => deleteComment(comment.id), 'The comment was not deleted. Try again.')} />
          )}
        </div>
      ))}
      {problem && <Problem text={problem} onRetry={comments === undefined ? start : undefined} />}
      <form className="comment-form" onSubmit={send}>
        <TextField className="grow" aria-label="Add a comment" placeholder="Add a comment" value={body} maxLength={COMMENT_MAX} onChangeText={setBody}
          autoCapitalize="sentences" autoCorrect="on" spellCheck />
        <Button type="submit" variant="secondary" label="Send" loading={busy} disabled={!body.trim()} />
      </form>
    </div>
  );
}

/** A fit check: who, when, the outfit, and its hearts and comments. `full` is the post's own page; `steal` offers Steal the look. */
export function PostCard({ post, full = false, steal = true }: { post: Post; full?: boolean; steal?: boolean }) {
  const [hearts, setHearts] = useState({ count: post.hearts, on: post.hearted });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(full);
  const [comments, setComments] = useState(post.comments);
  const items = sortItems(post.items);
  const urlOf = useSignedUrls('posts', [...items.map((item) => item.path), post.photoPath]);

  const toggle = async () => {
    if (saving) return;
    const before = hearts;
    const on = !before.on;
    setSaving(true);
    setFailed(false);
    setHearts({ count: Math.max(0, before.count + (on ? 1 : -1)), on });
    try {
      setHearts({ count: await setHeart(post.id, on), on });
    } catch {
      setHearts(before);
      setFailed(true);
    }
    setSaving(false);
  };

  const head = (
    <>
      <Avatar person={post} />
      <div className="grow">
        <strong>{post.mine ? 'You' : nameOf(post)}</strong>
        <span className="small muted">{longDate(post.date)}{post.weather ? ` · ${post.weather.text}` : ''}</span>
      </div>
    </>
  );

  return (
    <article className="oev-card post">
      {full ? <header className="post-head">{head}</header> : <Link href={`/friends/${post.id}`} className="post-head">{head}</Link>}
      <div className="post-items" style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(items.length + (post.photoPath ? 1 : 0), 3), 4)}, minmax(0, 1fr))` }}>
        {post.photoPath && <div className="garment photo">{urlOf(post.photoPath) && <img src={urlOf(post.photoPath)} alt={`${nameOf(post)} wearing it`} />}</div>}
        {items.map((item) => (
          <div key={item.path} className="garment">
            {urlOf(item.path) ? <img src={urlOf(item.path)} alt={CATEGORY_INFO[item.category].label} loading="lazy" /> : null}
          </div>
        ))}
      </div>
      <div className="post-actions">
        <Button variant={hearts.on ? 'soft' : 'secondary'} small icon={<Icon name="heart" size={16} fill={hearts.on ? 'currentColor' : 'none'} />}
          label={String(hearts.count)} aria-label={`Heart, ${hearts.count}`} aria-pressed={hearts.on} onPress={() => void toggle()} />
        {!full && (
          <Button variant="secondary" small icon={<Icon name="comment" size={16} />} label={comments === 1 ? '1 comment' : `${comments} comments`}
            aria-expanded={open} onPress={() => setOpen(!open)} />
        )}
        {steal && !post.mine && <Link href={`/friends/${post.id}/steal`} className={buttonClass({ variant: 'secondary', small: true })}><span className="oev-button-content"><Icon name="hanger" size={16} />Steal the look</span></Link>}
      </div>
      {failed && <Problem text="Your heart was not saved. Try again." />}
      {full && <h2>Comments</h2>}
      {open && <Comments post={post} onCount={setComments} />}
    </article>
  );
}
