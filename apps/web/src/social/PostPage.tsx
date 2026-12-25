'use client';

import { Card, EmptyState, Loading, Page } from 'oev-design-system/web';
import { useCallback, useState } from 'react';

import { fetchPost, nameOf } from '../cloud/social';
import { useNavigate } from '../router';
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
        action={{ label: 'See other fits', href: '/friends' }} />
    </Card>
  );
}

/** One fit check with its comments. */
export function PostPage({ id }: { id: string }) {
  const { data: post, error, reload } = useLoad(useCallback(() => fetchPost(id), [id]));
  const navigate = useNavigate();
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
    <Page
      title={!post ? 'Fit check' : post.mine ? 'Your fit check' : `${nameOf(post)}’s fit check`}
      back={{ href: '/friends', label: 'Friends' }}
      actions={post?.mine && (
        <Confirm label="Unshare" title="Take this fit back?" message="Friends stop seeing it, with its hearts and comments." yes="Unshare"
          disabled={busy} onConfirm={() => void unshare(post.date)} />
      )}
    >
      {failed && <Problem text="It could not be taken back. Check your connection and try again." />}
      {post === undefined && (error ? <Failed title="This fit could not be loaded" onRetry={reload} /> : <Loading />)}
      {post === null && <PostGone />}
      {post && <PostCard post={post} full />}
    </Page>
  );
}
