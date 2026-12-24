import { Avatar as SharedAvatar } from 'oev-design-system/web';

import { avatarUrl } from '../cloud/images';
import { nameOf, type Person } from '../cloud/social';

/** A person's picture, or their first letter on a colour of their own. */
export function Avatar({ person, size }: { person: Person; size?: number }) {
  return <SharedAvatar name={nameOf(person)} url={avatarUrl(person.avatarPath)} seed={person.userId} size={size} />;
}
