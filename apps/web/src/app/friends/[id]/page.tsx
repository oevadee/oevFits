import type { Metadata } from 'next';

import { PostPage } from '../../../social/PostPage';

export const metadata: Metadata = { title: 'Fit check' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PostPage id={(await params).id} />;
}
