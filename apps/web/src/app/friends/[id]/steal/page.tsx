import type { Metadata } from 'next';

import { StealPage } from '../../../../social/StealPage';

export const metadata: Metadata = { title: 'Steal the look' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StealPage id={(await params).id} />;
}
