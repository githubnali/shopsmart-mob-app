import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { call, messageOf } from '@/api/client';
import { getLoginNumber } from '@/features/auth/session';
import { createStore } from '@/utils/store';

/** What buyers think of a product, on the server (/v1/products/{id}/reviews). */
export type Review = { id: string; name: string; stars: number; text: string; at: number };
export type ProductReviews = {
  /** Average, number of ratings and ratings per star (5 first). Missing when nobody has rated it. */
  rating?: { score: number; count: number; spread: number[] };
  /** The review of the person who is logged in. `hidden`: the shop does not show it to others. */
  mine?: Review & { hidden: boolean };
  /** Of other people. */
  others: Review[];
};

type ServerReview = Omit<Review, 'at'> & { at: string };
type Answer = {
  rating: ProductReviews['rating'] | null;
  mine: (ServerReview & { hidden: boolean }) | null;
  items: ServerReview[];
};

type State = Record<string, { value?: ProductReviews; problem?: string }>;
const store = createStore<State>({});
const setState = (productId: string, next: State[string]) => store.set({ ...store.get(), [productId]: next });

const read = ({ rating, mine, items }: Answer): ProductReviews => ({
  rating: rating ?? undefined,
  mine: mine ? { ...mine, at: Date.parse(mine.at) } : undefined,
  others: items.map((item) => ({ ...item, at: Date.parse(item.at) })),
});

async function send(method: string, productId: string, body?: object) {
  const login = getLoginNumber();
  const value = read(await call<Answer>(method, `/products/${productId}/reviews`, body));
  if (login === getLoginNumber()) setState(productId, { value }); // not when someone else logged in meanwhile
}

/** Gets the newest reviews. Never throws. */
export async function loadReviews(productId: string) {
  const login = getLoginNumber();
  if (store.get()[productId]?.problem) setState(productId, {}); // trying again
  try {
    await send('GET', productId);
  } catch (error) {
    // What we got a moment ago stays on the screen.
    if (login === getLoginNumber() && !store.get()[productId]?.value) setState(productId, { problem: messageOf(error) });
  }
}

const nothing: State[string] = {};

/** The reviews of a product. Gets the newest version each time the page opens. */
export function useReviews(productId?: string): State[string] {
  useFocusEffect(
    useCallback(() => {
      if (productId) void loadReviews(productId);
    }, [productId]),
  );
  return store.useValue()[productId ?? ''] ?? nothing;
}

/** These throw an ApiProblem with a message for the person. */
export const saveReview = (productId: string, stars: number, text: string) => send('PUT', productId, { stars, text: text.trim() });
export const deleteReview = (productId: string) => send('DELETE', productId);
