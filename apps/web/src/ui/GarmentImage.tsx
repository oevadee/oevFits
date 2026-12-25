import { displayName } from '@oevfits/core/wardrobe/categories';

import type { Garment } from '../cloud/closet';
import { useSignedUrls } from '../cloud/images';
import { useCloset } from '../closet';

/** The garment's cutout on the theme's tile colour, as the phone shows it. */
export function GarmentImage({ garment, large = false, className = '' }: { garment: Garment | undefined; large?: boolean; className?: string }) {
  const { userId } = useCloset();
  const path = garment ? (large ? garment.cutout ?? garment.thumbnail : garment.thumbnail ?? garment.cutout) : null;
  const full = path ? `${userId}/${path}` : null;
  const urlOf = useSignedUrls('garments', [full]);
  const url = urlOf(full);
  return (
    <div className={`garment ${className}`}>
      {url ? <img src={url} alt={garment ? displayName(garment) : ''} loading="lazy" /> : <span className="garment-empty">{garment ? displayName(garment) : 'Removed'}</span>}
    </div>
  );
}
