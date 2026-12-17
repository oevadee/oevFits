import { useCallback, useEffect, useState } from 'react';

import { Button, Text } from '@/components';
import { countRejected, restoreRejected, subscribeOutfits } from '@/outfits/storage';

/** Takes back every "Not for me". Shows nothing while there is none. */
export function RejectedOutfits() {
  const [count, setCount] = useState(0);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  useEffect(() => {
    let active = true;
    const read = () =>
      void countRejected().then(
        (next) => active && setCount(next),
        (error: unknown) => console.warn('Could not count the outfits that were turned down', error),
      );
    read();
    const stop = subscribeOutfits(read);
    return () => {
      active = false;
      stop();
    };
  }, []);

  const restore = useCallback(async () => {
    setState('busy');
    try {
      await restoreRejected();
      setState('idle');
    } catch (error) {
      console.error('Could not bring the outfits back', error);
      setState('failed');
    }
  }, []);

  if (count === 0) return null;
  return (
    <>
      <Text color="textMuted">{`You said "Not for me" to ${count} ${count === 1 ? 'outfit' : 'outfits'}.`}</Text>
      <Button
        label={count === 1 ? 'Bring it back' : 'Bring them back'}
        variant="secondary"
        loading={state === 'busy'}
        onPress={() => void restore()}
      />
      {state === 'failed' ? (
        <Text color="danger" accessibilityRole="alert">
          That did not work. Try again.
        </Text>
      ) : null}
    </>
  );
}
