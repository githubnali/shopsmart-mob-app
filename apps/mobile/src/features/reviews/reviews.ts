import { getUser } from '@/features/auth/session';
import type { Product } from '@/features/catalog/catalog';
import { dayFromNow } from '@/utils/date';
import { createStore } from '@/utils/store';

/** TEST STAND-IN for reviews (/v1/products/{id}/reviews). The names and texts are made up. */
export type Review = { id: string; name: string; stars: number; text: string; at: number };

const sampleReviews: Record<string, Review[]> = {
  'fashion-style-plain-t-shirt': [
    { id: 'r1', name: 'Maya R.', stars: 5, text: 'Very soft and the fit is just right. I bought a second one.', at: dayFromNow(-3, 12) },
    { id: 'r2', name: 'Daniel K.', stars: 4, text: 'Good quality for the price. It came a day early.', at: dayFromNow(-9, 12) },
    { id: 'r3', name: 'Sofia L.', stars: 3, text: 'Nice T-shirt, but it is a little long on me. Think about one size smaller.', at: dayFromNow(-16, 12) },
    { id: 'r4', name: 'Arjun P.', stars: 4, text: 'Simple and comfortable. It kept its shape after washing.', at: dayFromNow(-24, 12) },
    { id: 'r5', name: 'Emma W.', stars: 2, text: 'The cotton is thinner than I expected.', at: dayFromNow(-31, 12) },
  ],
};

/** How the 174 ratings in the design could be spread, from 5 stars down to 1. They average 3.5. */
const sampleSpread: Record<string, number[]> = { 'fashion-style-plain-t-shirt': [48, 50, 36, 21, 19] };

/** The reviews this person has written, by product. */
const own = createStore<Record<string, Review>>({}, {});

export const useOwnReview = (productId: string): Review | undefined => own.useValue()[productId];

export function useReviews(productId: string): Review[] {
  const mine = useOwnReview(productId);
  return [...(mine ? [mine] : []), ...(sampleReviews[productId] ?? [])];
}

/** Average, number of ratings and ratings per star (5 first). Undefined when nobody has rated it. */
export function useRating(product: Product) {
  const mine = useOwnReview(product.id);
  const spread = [...(sampleSpread[product.id] ?? [0, 0, 0, 0, 0])];
  if (mine) spread[5 - mine.stars]++;
  const count = spread.reduce((sum, number) => sum + number, 0);
  if (count === 0) return undefined;
  const total = spread.reduce((sum, number, index) => sum + number * (5 - index), 0);
  return { score: Math.round((total / count) * 10) / 10, count, spread };
}

export async function saveReview(productId: string, stars: number, text: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 600));
  const [first, last] = getUser().fullName.split(/\s+/);
  const name = last ? `${first} ${last[0]}.` : first; // other people see only the first letter of the last name
  own.set({ ...own.get(), [productId]: { id: 'mine', name, stars, text: text.trim(), at: Date.now() } });
}
