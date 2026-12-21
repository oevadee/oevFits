import { avatarUrl } from '../cloud/images';
import { nameOf, type Person } from '../cloud/social';

/** A friend's picture, or their first letter on a colour of their own. */
const COLORS = ['#FF8A1F', '#2EE6D6', '#FF5C9A', '#FFD23F', '#6B8FFF', '#C6FF3D', '#886CC3'];

export function Avatar({ person, size = 36 }: { person: Person; size?: number }) {
  const url = avatarUrl(person.avatarPath);
  const name = nameOf(person);
  const color = COLORS[[...person.userId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];
  return url ? (
    <img className="avatar" src={url} alt="" width={size} height={size} />
  ) : (
    <span className="avatar" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }} aria-hidden="true">
      {name.replace('@', '').charAt(0).toUpperCase()}
    </span>
  );
}
