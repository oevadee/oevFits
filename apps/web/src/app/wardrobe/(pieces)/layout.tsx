import type { ReactNode } from 'react';

import { Wardrobe } from '../../../screens/Wardrobe';

/** The list and the form of a piece are one screen, which stays, so that the filters are still there after editing. */
export default function PiecesLayout({ children }: { children: ReactNode }) {
  return <><Wardrobe />{children}</>;
}
