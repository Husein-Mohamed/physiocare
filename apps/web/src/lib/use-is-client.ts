'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** False during prerender and hydration, true afterwards — without a setState-in-effect. */
export function useIsClient() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
