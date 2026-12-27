import { type Product, useCatalog } from '@/features/catalog/catalog';
import { money } from '@/utils/money';
import { createStore } from '@/utils/store';

/**
 * TEST STAND-IN for the cart on the server (/v1/cart).
 * The bill is worked out here only for now. The real server must calculate every amount itself.
 */
type CartItem = { productId: string; size?: string; quantity: number };
export type CartLine = CartItem & { id: string; product: Product };

export const MAX_QUANTITY = 10;
const SHIPPING = 15;
const TAX_RATE = 0.08;

type Coupon = {
  code: string;
  title: string;
  /** The items in the cart must cost at least this much. */
  minimum: number;
  firstOrderOnly?: boolean;
  saves: (itemTotal: number) => number;
};

/** FIRSTPURCHASE is in the design. The others are made up. */
const coupons: Coupon[] = [
  { code: 'FIRSTPURCHASE', title: '$5 off your first order', minimum: 0, firstOrderOnly: true, saves: () => 5 },
  {
    code: 'STYLE10',
    title: '10% off when you spend $100 or more, up to $20',
    minimum: 100,
    saves: (itemTotal) => Math.min(20, Math.round(itemTotal * 0.1)),
  },
  { code: 'FREESHIP', title: 'Free shipping when you spend $150 or more', minimum: 150, saves: () => SHIPPING },
];

/** A coupon with what it does for the present cart. `reason` says why it cannot be used now. */
export type Offer = { code: string; title: string; saves: number; reason?: string };

function getOffers(itemTotal: number, hasOrdered: boolean): Offer[] {
  return coupons.map(({ code, title, minimum, firstOrderOnly, saves }) => ({
    code,
    title,
    saves: Math.min(saves(itemTotal), itemTotal + SHIPPING),
    reason:
      firstOrderOnly && hasOrdered
        ? 'Only for your first order'
        : itemTotal < minimum
          ? `Add ${money(minimum - itemTotal)} more to use this offer`
          : undefined,
  }));
}

/** `coupon` is a chosen code, 'best' to pick the one that saves most, or 'none'. */
type CartState = { items: CartItem[]; hasOrdered: boolean; coupon: string };

const store = createStore<CartState>(
  {
    // These two add up to the bill shown in the design.
    items: [
      { productId: 'fashion-style-plain-t-shirt', size: 'M', quantity: 2 },
      { productId: 'skeleton-print-t-shirt', size: 'S', quantity: 1 },
    ],
    hasOrdered: false,
    coupon: 'best',
  },
  { items: [], hasOrdered: false, coupon: 'best' },
);

const idOf = (productId: string, size?: string) => `${productId}-${size ?? ''}`;

const setItems = (items: CartItem[]) => store.set({ ...store.get(), items });

/** The cart's items and bill. */
export function useCart() {
  const { getProduct } = useCatalog();
  const { items, hasOrdered, coupon: choice } = store.useValue();
  const lines = items.flatMap((item): CartLine[] => {
    const product = getProduct(item.productId);
    return product ? [{ ...item, id: idOf(item.productId, item.size), product }] : [];
  });

  // Rounded to whole cents, because adding decimals leaves tiny errors.
  const itemTotal = Math.round(lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0) * 100) / 100;
  const offers = getOffers(itemTotal, hasOrdered);
  const usable = offers.filter((offer) => !offer.reason).sort((a, b) => b.saves - a.saves);
  // A chosen coupon that no longer fits the cart is replaced by the best one that does.
  const coupon = choice === 'none' ? undefined : (usable.find((offer) => offer.code === choice) ?? usable[0]);
  const discount = coupon?.saves ?? 0;
  const taxes = Math.round(itemTotal * TAX_RATE);
  const bill = { itemTotal, shipping: SHIPPING, discount, taxes, toPay: itemTotal + SHIPPING - discount + taxes };

  return { lines, offers, coupon, bill };
}

export const chooseCoupon = (code: string) => store.set({ ...store.get(), coupon: code });
export const removeCoupon = () => chooseCoupon('none');

export const getCartItems = () => store.get().items;

export function addToCart(productId: string, size?: string) {
  const items = store.get().items;
  const id = idOf(productId, size);
  const existing = items.find((item) => idOf(item.productId, item.size) === id);
  if (existing) setQuantity(id, Math.min(existing.quantity + 1, MAX_QUANTITY));
  else setItems([...items, { productId, size, quantity: 1 }]);
}

export const setQuantity = (id: string, quantity: number) =>
  setItems(store.get().items.map((item) => (idOf(item.productId, item.size) === id ? { ...item, quantity } : item)));

export const removeFromCart = (id: string) =>
  setItems(store.get().items.filter((item) => idOf(item.productId, item.size) !== id));

/** After an order: empties the cart. The first-purchase coupon works only once. */
export const finishCart = () => store.set({ items: [], hasOrdered: true, coupon: 'best' });
