import { Page } from 'oev-design-system/web';

import { Link } from '../router';
import { Overview } from './Overview';
import { Requests } from './Requests';
import { Users } from './Users';

const TABS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/requests', label: 'Category requests' },
] as const;

/** Only reached by accounts in public.admins: the app sends everyone else back to Today. */
export function AdminPanel({ path }: { path: string }) {
  const tab = TABS.find((item) => item.href === path)?.href ?? '/admin';
  return (
    <Page
      title="Admin"
      subtitle="Only you see this"
      width="wide"
      actions={(
        <nav className="chips" aria-label="Admin sections">
          {TABS.map((item) => (
            <Link key={item.href} href={item.href} className={item.href === tab ? 'oev-chip oev-selected' : 'oev-chip'} aria-current={item.href === tab ? 'page' : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
      )}
    >
      {tab === '/admin' && <Overview />}
      {tab === '/admin/users' && <Users />}
      {tab === '/admin/requests' && <Requests />}
    </Page>
  );
}
