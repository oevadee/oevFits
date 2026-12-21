import { useCallback, useState } from 'react';

import { fetchPost, nameOf } from '../cloud/social';
import { Link, navigate } from '../router';
import { Confirm } from '../ui/Confirm';
import { useLoad } from '../useLoad';
import { PostCard } from './PostCard';
import { unshareDay } from './share';

/** Shown for a post that was taken back, never existed, or belongs to someone who is not a friend. */
export function PostGone() {
  return (
    <div className="card empty">
      <h2>This fit is gone</h2>
      <p className="muted">Its owner took it back, or you are no longer friends.</p>
    </div>
  );
}

/** One fit check with its comments. */
export function PostPage({ id }: { id: string }) {
  const { data: post, error, reload } = useLoad(useCallback(() => fetchPost(id), [id]));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const unshare = async (date: string) => {
    setBusy(true);
    setFailed(false);
    try {
      await unshareDay(date);
      navigate('/friends', true);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Link href="/friends" className="link small">Back to Friends</Link>
          <h1>{!post ? 'Fit check' : post.mine ? 'Your fit check' : `${nameOf(post)}’s fit check`}</h1>
        </div>
        {post?.mine && (
          <Confirm label="Unshare" question="Take this fit back? Friends stop seeing it, with its hearts and comments." yes="Unshare"
            disabled={busy} onConfirm={() => void unshare(post.date)} />
        )}
      </header>
      {failed && <p className="error" role="alert">It could not be taken back. Check your connection and try again.</p>}
      {post === undefined && (error
        ? <p className="error">This fit could not be loaded. <button className="link" onClick={reload}>Retry</button></p>
        : <p className="muted">Loading…</p>)}
      {post === null && <PostGone />}
      {post && <div className="post-page"><PostCard post={post} full /></div>}
    </div>
  );
}
