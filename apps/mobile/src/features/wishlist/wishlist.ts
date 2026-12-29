import { useEffect } from 'react';

import { messageOf } from '@/api/client';
import { showToast } from '@/components/Toast';
import { getLoginNumber } from '@/features/auth/session';
import { createServerStore } from '@/utils/serverStore';
import { createStore } from '@/utils/store';

/** The products marked with a heart, on the server (/v1/wishlist). The newest comes first. */
export const wishlistStore = createServerStore('/wishlist', ({ items }: { items: string[] }) => items);

/**
 * Hearts that were tapped but are not saved yet. They show at once, so nobody has to wait for the server.
 * `tap` tells a newer tap on the same heart from an older one.
 */
type Tapped = Record<string, { on: boolean; tap: number }>;
const tappedStore = createStore<Tapped>({}, {});
let taps = 0;

const none: string[] = [];

/** What the server has, with the newest taps on top of it. */
function merge(saved: string[], tapped: Tapped): string[] {
  const added = Object.keys(tapped).filter((id) => tapped[id].on && !saved.includes(id));
  return [...added.reverse(), ...saved.filter((id) => tapped[id]?.on !== false)];
}

let loadingFor: number | undefined;

/** Many hearts can be on one page. Together they ask the server once. */
async function loadOnce() {
  const login = getLoginNumber();
  if (loadingFor === login) return;
  loadingFor = login;
  await wishlistStore.load();
  if (loadingFor === login) loadingFor = undefined;
}

/** The ids of the products with a heart. */
export function useWishlist(): string[] {
  const { value: saved } = wishlistStore.useState();
  const tapped = tappedStore.useValue();
  const missing = !saved;
  useEffect(() => {
    if (missing) void loadOnce();
  }, [missing]);
  return merge(saved ?? none, tapped);
}

/** Turns a heart on or off. When it cannot be saved, the heart goes back and a message says why. */
export async function setWish(productId: string, on: boolean) {
  const login = getLoginNumber();
  const tap = ++taps;
  tappedStore.set({ ...tappedStore.get(), [productId]: { on, tap } });
  try {
    await wishlistStore.send(on ? 'PUT' : 'DELETE', `/${productId}`);
  } catch (problem) {
    if (login === getLoginNumber()) {
      showToast({ title: 'Wishlist not saved', message: messageOf(problem), tone: 'error' });
    }
  }
  const { [productId]: newest, ...others } = tappedStore.get();
  if (newest?.tap === tap) tappedStore.set(others); // otherwise it was tapped again meanwhile
}

export const toggleWishlist = (productId: string) =>
  void setWish(productId, !merge(wishlistStore.get() ?? none, tappedStore.get()).includes(productId));
