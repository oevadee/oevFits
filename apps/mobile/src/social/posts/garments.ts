import type { Garment } from '@oevfits/core/wardrobe/types';

import type { PostItem } from './api';

/**
 * Stand-ins for the garments of a post, so that it is laid out and named like any outfit. Their
 * photo paths are the paths in the posts bucket.
 */
export function garmentsOfPost(postId: string, items: readonly PostItem[]): Garment[] {
  return items.map((item, index) => ({
    id: `${postId}/${index}`,
    createdAt: 0,
    updatedAt: 0,
    name: '',
    category: item.category,
    seasons: [],
    warmth: item.warmth,
    pattern: item.pattern,
    colors: item.colors,
    rainOk: false,
    occasions: [],
    status: 'available',
    note: '',
    photo: { cutoutPath: item.path, thumbnailPath: item.path, originalPath: item.path, width: item.width, height: item.height },
  }));
}
