import { getProduct, type Product } from '@/features/catalog/catalogData';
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
const COUPON = { code: 'FIRSTPURCHASE', amount: 5 };

const store = createStore<{ items: CartItem[]; couponUsed: boolean }>(
  {
    // These two add up to the bill shown in the design.
    items: [
      { productId: 'p21', size: 'M', quantity: 2 },
      { productId: 'p22', size: 'S', quantity: 1 },
    ],
    couponUsed: false,
  },
  { items: [], couponUsed: false },
);

const idOf = (productId: string, size?: string) => `${productId}-${size ?? ''}`;

const setItems = (items: CartItem[]) => store.set({ ...store.get(), items });

/** The cart's items and bill. */
export function useCart() {
  const { items, couponUsed } = store.useValue();
  const lines = items.flatMap((item): CartLine[] => {
    const product = getProduct(item.productId);
    return product ? [{ ...item, id: idOf(item.productId, item.size), product }] : [];
  });

  const itemTotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const coupon = couponUsed ? undefined : COUPON;
  const discount = Math.min(coupon?.amount ?? 0, itemTotal);
  const taxes = Math.round(itemTotal * TAX_RATE);
  const bill = { itemTotal, shipping: SHIPPING, discount, taxes, toPay: itemTotal + SHIPPING - discount + taxes };

  return { lines, coupon, bill };
}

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
export const finishCart = () => store.set({ items: [], couponUsed: true });
