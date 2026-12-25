import { ANY_STATUS, type Garment } from '@oevfits/core/wardrobe/types';
import { useState } from 'react';

import { useGarments } from '../storage';
import { toQuery, type WardrobeFilter } from './filter';
import { recallList } from './lastList';
import { pagesFor, pageToShow } from './pager';

type Pages = {
  pages: Garment[];
  /** The garment on screen, or `null` when none is left. */
  current: Garment | null;
  show: (id: string) => void;
  loading: boolean;
  error: string | null;
  retry: () => void;
};

type Opened = { order: string[]; showArchived: boolean };

function openedFrom(garments: Garment[], id: string, filter: WardrobeFilter): Opened {
  const order = garments.map((garment) => garment.id);
  // A garment opened from elsewhere may not fit the filter. Then it is the only page.
  return order.includes(id)
    ? { order, showArchived: filter.statuses.includes('archived') }
    : { order: [id], showArchived: true };
}

/** The pages of the pager: the list the user came from, kept in its order while it is open. */
export function usePages(openedId: string, filter: WardrobeFilter): Pages {
  const [remembered] = useState(() => recallList(filter, openedId));
  const [opened, setOpened] = useState<Opened | null>(() => remembered && openedFrom(remembered, openedId, filter));
  const [currentId, setCurrentId] = useState(openedId);

  const matching = useGarments(toQuery(filter));
  const live = useGarments({ statuses: ANY_STATUS });
  if (!opened && !matching.loading && !matching.error) {
    setOpened(openedFrom(matching.garments, openedId, filter));
  }

  const unread = live.garments.length === 0 && (live.loading || live.error !== null);
  const garments = unread ? (remembered ?? []) : live.garments;
  const order = opened?.order ?? [];
  const pages = pagesFor(order, garments, opened?.showArchived ?? false);
  const shownId = pageToShow(order, pages, currentId);
  // Remembers the neighbour, so a garment that comes back does not pull the view back to it.
  if (shownId !== null && shownId !== currentId) setCurrentId(shownId);

  return {
    pages,
    current: pages.find((garment) => garment.id === shownId) ?? null,
    show: setCurrentId,
    loading: pages.length === 0 && (matching.loading || live.loading),
    error: live.error ?? (opened ? null : matching.error),
    retry: () => {
      matching.retry();
      live.retry();
    },
  };
}
