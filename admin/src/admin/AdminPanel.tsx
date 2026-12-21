import { CutoutTest } from '../lab/CutoutTest';
import { Link } from '../router';
import { Icon } from '../ui/icons';
import { Overview } from './Overview';
import { Requests } from './Requests';
import { Users } from './Users';

const TABS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/requests', label: 'Category requests' },
  { href: '/admin/cutout-test', label: 'Cutout test' },
] as const;

/** Only reached by accounts in public.admins: the app sends everyone else back to Today. */
export function AdminPanel({ path }: { path: string }) {
  const tab = TABS.find((item) => item.href === path)?.href ?? '/admin';
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="badge"><Icon name="admin" size={14} />Only your account sees this</span>
          <h1>Admin</h1>
        </div>
        <nav className="segmented" aria-label="Admin sections">
          {TABS.map((item) => (
            <Link key={item.href} href={item.href} className={item.href === tab ? 'seg active' : 'seg'} aria-current={item.href === tab ? 'page' : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      {tab === '/admin' && <Overview />}
      {tab === '/admin/users' && <Users />}
      {tab === '/admin/requests' && <Requests />}
      {tab === '/admin/cutout-test' && <CutoutTest />}
    </div>
  );
}
