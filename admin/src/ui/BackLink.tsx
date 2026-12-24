import { Link } from '../router';
import { Icon } from './icons';

/** Above the title of a page that was opened from another one. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="back"><Icon name="left" size={18} />{label}</Link>;
}
