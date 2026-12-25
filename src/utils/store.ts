import { useSyncExternalStore } from 'react';

/**
 * TEST STAND-IN: small in-memory storage shared between screens. It empties when the app reloads.
 * `sample` is what the test person starts with; `empty` is what a newly signed-up person starts with.
 */
let isNewAccount = false;
const resets = new Set<() => void>();

export function createStore<T>(sample: T, empty: T) {
  let value = isNewAccount ? empty : sample;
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

/** Empties every store, so a new account does not see the previous person's cart or orders. */
export function clearStores() {
  isNewAccount = true;
  resets.forEach((reset) => reset());
}
