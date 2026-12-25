import type { Metadata } from 'next';

import { ProfilePage } from '../../settings/ProfilePage';

export const metadata: Metadata = { title: 'Profile' };

export default function Page() {
  return <ProfilePage />;
}
