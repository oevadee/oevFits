import { Switch } from '@/components';

import { setOccasionsEnabled, useOccasionsEnabled } from './occasions';

/** Settings > Occasions. */
export function OccasionsSection() {
  return (
    <Switch
      label="Use occasions"
      note="Tag clothes for work, sport, going out and more, then pick today's occasion above the outfits."
      value={useOccasionsEnabled()}
      onChange={(on) => setOccasionsEnabled(on)}
    />
  );
}
