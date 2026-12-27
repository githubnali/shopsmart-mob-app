import type { ImageProps } from 'expo-image';
import { useEffect } from 'react';

import { call, messageOf, photoAddress } from '@/api/client';
import { getLoginNumber } from '@/features/auth/session';
import { createStore } from '@/utils/store';

/**
 * The cart on the server (/v1/cart). Every change is sent there and the whole cart comes back.
 * The server checks the stock and works out every amount. The app only shows them.
 */

export type CartLine = {
  /** One size of one product. */
  id: string;
  productId: string;
  title: string;
  description: string;
  size?: string;
  image?: ImageProps['source'];
  quantity: number;
  /** The most this person can have: what we have left, up to 10. */
  max: number;
  /** Price of all of them together, in dollars. */
  total: number;
  /** Stock can run out while something waits in the cart. */
  problem?: 'SOLD_OUT' | 'NOT_ENOUGH';
};

/** A coupon with what it does for this cart. `reason` says why it cannot be used now. */
export type Offer = { code: string; title: string; saves: number; reason?: string };

type Cart = {
  lines: CartLine[];
  offers: Offer[];
  coupon?: Offer;
  bill: { itemTotal: number; shipping: number; discount: number; taxes: number; toPay: number };
  /** False when it is empty, or when we no longer have enough of something. */
  canOrder: boolean;
};

/** Amounts are in cents. */
type Money = { amount: number };
type ServerOffer = { code: string; title: string; saves: Money; reason?: string };
type ServerCart = {
  items: {
    variantId: string;
    productId: string;
    title: string;
    description: string;
    size: string | null;
    photo: string | null;
    lineTotal: Money;
    quantity: number;
    maxQuantity: number;
    problem: 'SOLD_OUT' | 'NOT_ENOUGH' | null;
  }[];
  offers: ServerOffer[];
  coupon: ServerOffer | null;
  summary: { itemTotal: Money; shipping: Money; discount: Money; tax: Money; total: Money };
  canCheckout: boolean;
};

const dollars = ({ amount }: Money) => amount / 100;
const toOffer = ({ saves, ...offer }: ServerOffer): Offer => ({ ...offer, saves: dollars(saves) });

const toCart = ({ items, offers, coupon, summary, canCheckout }: ServerCart): Cart => ({
  lines: items.map(({ variantId, size, photo, lineTotal, maxQuantity, problem, ...item }) => ({
    ...item,
    id: variantId,
    size: size ?? undefined,
    image: photo ? { uri: photoAddress(photo) } : undefined,
    max: maxQuantity,
    total: dollars(lineTotal),
    problem: problem ?? undefined,
  })),
  offers: offers.map(toOffer),
  coupon: coupon ? toOffer(coupon) : undefined,
  bill: {
    itemTotal: dollars(summary.itemTotal),
    shipping: dollars(summary.shipping),
    discount: dollars(summary.discount),
    taxes: dollars(summary.tax),
    toPay: dollars(summary.total),
  },
  canOrder: canCheckout,
});

const nothing: Cart = {
  lines: [],
  offers: [],
  bill: { itemTotal: 0, shipping: 0, discount: 0, taxes: 0, toPay: 0 },
  canOrder: false,
};

type State = { cart?: Cart; problem?: string };
const store = createStore<State>({}, {});

export const useCartState = () => store.useValue();
export const useCart = () => useCartState().cart ?? nothing;

/** For a page that needs to know what is in the cart, but can open without it. */
export function useCartLines() {
  const { cart } = useCartState();
  const missing = !cart;
  useEffect(() => {
    if (missing) void loadCart();
  }, [missing]);
  return cart?.lines ?? nothing.lines;
}

/** Requests go one after another, so an older answer can never replace a newer one. */
let last: Promise<unknown> = Promise.resolve();

function send(method: string, path = '', body?: object): Promise<Cart> {
  const login = getLoginNumber();
  const next = last.then(async () => {
    const cart = toCart(await call<ServerCart>(method, `/cart${path}`, body));
    // Someone else may have logged in while we were waiting. This is not their cart.
    if (login === getLoginNumber()) store.set({ cart });
    return cart;
  });
  last = next.catch(() => {});
  return next;
}

/** Gets the newest prices and stock. Never throws. */
export async function loadCart(): Promise<void> {
  const login = getLoginNumber();
  if (store.get().problem) store.set({}); // trying again
  try {
    await send('GET');
  } catch (error) {
    // When there is a cart from a moment ago, that stays on the screen.
    if (login === getLoginNumber() && !store.get().cart) store.set({ problem: messageOf(error) });
  }
}

// These throw an ApiProblem with a message for the person, such as "Sorry, we have only 3 left."
export const addToCart = (id: string) => send('POST', '/items', { variantId: id });
export const setQuantity = (id: string, quantity: number) => send('PATCH', `/items/${id}`, { quantity });
export const removeFromCart = (id: string) => send('DELETE', `/items/${id}`);
export const applyCoupon = (code: string) => send('POST', '/coupon', { code });
export const removeCoupon = () => send('DELETE', '/coupon');

/** The newest cart, for ordering. */
export const checkCart = () => send('GET');
/** After an order. */
export const emptyCart = () => send('DELETE');
