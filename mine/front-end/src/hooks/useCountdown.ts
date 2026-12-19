import { useCallback, useEffect, useState } from 'react';

/**
 * Wall-clock based countdown (stays accurate when the app is backgrounded).
 * Returns the remaining whole seconds and a `restart` function.
 */
export function useCountdown(seconds: number) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + seconds * 1000);
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    tick();
    if (endsAt <= Date.now()) return undefined;
    const id = setInterval(() => {
      tick();
      if (Date.now() >= endsAt) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [endsAt]);

  const restart = useCallback(() => setEndsAt(Date.now() + seconds * 1000), [seconds]);
  return { remaining, restart };
}
