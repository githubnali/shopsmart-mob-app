import { useSyncExternalStore } from 'react';

/**
 * TEST STAND-IN: small in-memory storage shared between screens. It empties when the app reloads.
 * `sample` is what the app shows until the server has the real thing; `empty` is what a new person starts with.
 */
type Start = 'sample' | 'empty';
let start: Start = 'sample';
const resets = new Set<() => void>();

export function createStore<T>(sample: T, empty: T) {
  const first = () => (start === 'empty' ? empty : sample);
  let value = first();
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
  resets.add(() => set(first()));

  /** Screens using `useValue` redraw by themselves when the value changes. */
  return { get, set, useValue: () => useSyncExternalStore(subscribe, get, get) };
}

/** Starts every store again, so nobody sees the previous person's cart or orders. */
export function resetStores(from: Start) {
  start = from;
  resets.forEach((reset) => reset());
}
