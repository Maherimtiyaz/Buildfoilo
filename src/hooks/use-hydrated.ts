"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** true on the client after hydration, false during SSR — without an effect + setState. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
