import { createStore } from '@/utils/store';

/** Ids of the products marked with a heart. With a backend: GET, POST and DELETE /v1/wishlist. */
const store = createStore<string[]>([], []);

export const useWishlist = () => store.useValue();

export function toggleWishlist(productId: string) {
  const ids = store.get();
  store.set(ids.includes(productId) ? ids.filter((id) => id !== productId) : [...ids, productId]);
}
