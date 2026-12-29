import { useSyncExternalStore } from 'react';

/** Small storage shared between screens. It is only kept in memory, so it empties when the app reloads. */
const resets = new Set<() => void>();

export function createStore<T>(empty: T) {
  let value = empty;
  const listeners = new Set<() => void>();

  const get = () => value;
  const set = (next: T) => {
    value = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  resets.add(() => set(empty));

  /** Screens using `useValue` redraw by themselves when the value changes. */
  return { get, set, useValue: () => useSyncExternalStore(subscribe, get, get) };
}

/** Starts every store again, so nobody sees the previous person's cart or orders. */
export function resetStores() {
  resets.forEach((reset) => reset());
}
