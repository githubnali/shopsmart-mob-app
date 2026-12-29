import { useEffect } from 'react';

import { createServerStore } from '@/utils/serverStore';

/**
 * The cards someone saved while paying. The payment company keeps them. Neither this app nor our server ever sees a
 * whole card number: it is only typed on the payment company's own page.
 */
export type SavedCard = { id: string; brand: string; last4: string; expiry: string };

type Options = {
  /** Whether paying online is possible at all. */
  online: boolean;
  /** The server has no payment company yet, and shows a practice page. */
  practice: boolean;
  cards: SavedCard[];
};

export const paymentStore = createServerStore('/payments', (options: Options) => options);

export function usePaymentOptions() {
  const state = paymentStore.useState();
  const missing = !state.value && !state.problem;
  useEffect(() => {
    if (missing) void paymentStore.load();
  }, [missing]);
  return state;
}

/** Throws an ApiProblem with a message for the person. */
export async function removeCard(id: string): Promise<void> {
  await paymentStore.send('DELETE', `/cards/${id}`);
}
