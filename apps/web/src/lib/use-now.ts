'use client';

import { useEffect, useState } from 'react';

/**
 * The current time, refreshed every `intervalMs`, so countdowns and "late" flags stay live.
 * Call it only in components that render after client data has loaded (never during prerender).
 */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
