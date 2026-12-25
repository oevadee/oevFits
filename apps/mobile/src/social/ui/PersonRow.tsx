import type { ReactNode } from 'react';

import { Avatar, Row } from '@/components';

import type { Person } from '../friends/api';
import { avatarOf, nameOf } from '../friends/names';

/** The shared `Row` for a person: their name and username, and a button at the end. */
export function PersonRow({ person, note, children }: { person: Person; note?: string; children?: ReactNode }) {
  const name = nameOf(person);
  const handle = `@${person.username}`;
  return (
    <Row
      title={name}
      lines={[[name !== handle && handle, note].filter(Boolean).join(' \u00B7 ')]}
      picture={<Avatar {...avatarOf(person)} size={44} />}
    >
      {children}
    </Row>
  );
}
