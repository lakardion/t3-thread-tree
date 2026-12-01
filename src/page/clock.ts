import { useSyncExternalStore } from "react";

const TICK_MS = 60_000;
const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;

/** One shared minute interval. It runs while a component uses `useNow`. */
const subscribe = (fn: () => void) => {
  if (listeners.size === 0) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, TICK_MS);
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) clearInterval(timer);
  };
};

/** The time, renewed every minute. Only the component that calls it renders again. */
export const useNow = () => useSyncExternalStore(subscribe, () => now, Date.now);
