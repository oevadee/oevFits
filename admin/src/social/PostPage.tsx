import { Card, EmptyState, Loading } from 'oev-design-system/web';
import { useCallback, useState } from 'react';

import { fetchPost, nameOf } from '../cloud/social';
import { navigate } from '../router';
import { BackLink } from '../ui/BackLink';
import { Confirm } from '../ui/Confirm';
import { Failed, Problem } from '../ui/Problem';
import { useLoad } from '../useLoad';
import { PostCard } from './PostCard';
import { unshareDay } from './share';

/** Shown for a post that was taken back, never existed, or belongs to someone who is not a friend. */
export function PostGone() {
  return (
    <Card>
      <EmptyState title="This fit is gone" body="Its owner took it back, or you are no longer friends."
        action={{ label: 'See other fits', onPress: () => navigate('/friends') }} />
    </Card>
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
          <BackLink href="/friends" label="Friends" />
          <h1>{!post ? 'Fit check' : post.mine ? 'Your fit check' : `${nameOf(post)}’s fit check`}</h1>
        </div>
        {post?.mine && (
          <Confirm label="Unshare" title="Take this fit back?" message="Friends stop seeing it, with its hearts and comments." yes="Unshare"
            disabled={busy} onConfirm={() => void unshare(post.date)} />
        )}
      </header>
      {failed && <Problem text="It could not be taken back. Check your connection and try again." />}
      {post === undefined && (error ? <Failed title="This fit could not be loaded" onRetry={reload} /> : <Loading />)}
      {post === null && <PostGone />}
      {post && <div className="post-page"><PostCard post={post} full /></div>}
    </div>
  );
}
