import { defaultDetails } from '../../categories';
import type { Garment } from '../../types';

export function garment(id: string, patch: Partial<Garment> = {}): Garment {
  return {
    ...defaultDetails(patch.category ?? 'tshirt'),
    id,
    createdAt: 0,
    updatedAt: 0,
    name: `Garment ${id}`,
    photo: {
      cutoutPath: `garments/${id}/cutout.webp`,
      thumbnailPath: `garments/${id}/thumbnail.png`,
      originalPath: `garments/${id}/original.jpg`,
      width: 800,
      height: 1000,
    },
    ...patch,
  };
}
