import { checkCart, emptyCart } from '@/features/cart/cart';
import { type Address, addressLines, addressTitle, getSelectedAddress } from '@/features/checkout/addresses';
import { notify } from '@/features/inbox/inbox';
import { dayFromNow } from '@/utils/date';
import { createStore } from '@/utils/store';

/**
 * TEST STAND-IN for orders (/v1/orders). No payment is taken and nothing is sent.
 * Each product is tracked by itself, so products bought together share only the order number.
 */
export type OrderStep = 'PLACED' | 'READY' | 'OUT_FOR_DELIVERY' | 'DELIVERED';
export type RequestType = 'EXCHANGE' | 'RETURN';

export type Order = {
  id: string;
  number: string;
  productId: string;
  size?: string;
  quantity: number;
  status: OrderStep | 'CANCELLED';
  /** When each finished step happened. */
  times: Partial<Record<OrderStep, number>>;
  /** Expected delivery. */
  arrivesAt: number;
  /** A copy, so editing a saved address later does not change old orders. */
  deliverTo: { label: string; title: string; lines: string };
  /** Set after asking to exchange or return it. */
  request?: { type: RequestType; at: number; expectedAt: number; reason?: string; newSize?: string };
};

export const orderSteps: Record<OrderStep, { title: string; text: string }> = {
  PLACED: { title: 'Order placed', text: 'Your package is waiting to leave' },
  READY: { title: 'Ready to deliver', text: 'Your item has been picked. Soon it will be out for delivery' },
  OUT_FOR_DELIVERY: { title: 'Out for delivery', text: 'Your item is out for delivery by our courier partner.' },
  DELIVERED: { title: 'Order delivered', text: 'Your order has arrived' },
};
export const stepOrder = Object.keys(orderSteps) as OrderStep[];

const RETURN_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

const copyAddress = (address: Address) => ({
  label: address.label,
  title: addressTitle(address),
  lines: addressLines(address),
});

const work = { label: 'Work', title: 'Work 💼', lines: '550 Hickpoochee Ave LaBelle Florida\nUnited States - 33935' };

const deliveredOn = (day: number) => ({
  PLACED: dayFromNow(day - 1, 13),
  READY: dayFromNow(day, 11, 15),
  OUT_FOR_DELIVERY: dayFromNow(day, 13),
  DELIVERED: dayFromNow(day, 19),
});

// Dates count back from today, so the 7 days for returns have not passed for the first ones.
const sampleOrders: Order[] = [
  {
    id: 'o1',
    number: '4574574574',
    productId: 'skeleton-print-t-shirt',
    size: 'M',
    quantity: 3,
    status: 'READY',
    times: { PLACED: dayFromNow(-1, 13), READY: dayFromNow(0, 0, 15) },
    arrivesAt: dayFromNow(1, 14),
    deliverTo: work,
  },
  {
    id: 'o2',
    number: '4574574321',
    productId: 'skeleton-print-t-shirt',
    size: 'S',
    quantity: 1,
    status: 'DELIVERED',
    times: deliveredOn(-3),
    arrivesAt: dayFromNow(-3, 14),
    deliverTo: work,
    request: { type: 'EXCHANGE', at: dayFromNow(-1, 10), expectedAt: dayFromNow(3, 14), newSize: 'M' },
  },
  {
    id: 'o3',
    number: '4574573988',
    productId: 'fashion-style-plain-t-shirt',
    size: 'L',
    quantity: 3,
    status: 'DELIVERED',
    times: deliveredOn(-2),
    arrivesAt: dayFromNow(-2, 14),
    deliverTo: work,
  },
  {
    id: 'o4',
    number: '4574571260',
    productId: 'groove-x53',
    quantity: 1,
    status: 'DELIVERED',
    times: deliveredOn(-20),
    arrivesAt: dayFromNow(-20, 14),
    deliverTo: work,
  },
  {
    id: 'o5',
    number: '4574572045',
    productId: 'oversized-black-jacket',
    size: 'M',
    quantity: 1,
    status: 'DELIVERED',
    times: deliveredOn(-5),
    arrivesAt: dayFromNow(-5, 14),
    deliverTo: work,
    request: { type: 'RETURN', at: dayFromNow(-1, 16), expectedAt: dayFromNow(1, 14), reason: 'Does not fit' },
  },
];

const store = createStore<Order[]>(sampleOrders, []);
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Newest first. */
export const useOrders = () => store.useValue();

const change = (id: string, changes: Partial<Order>) =>
  store.set(store.get().map((order) => (order.id === id ? { ...order, ...changes } : order)));

/** Orders everything in the cart. Returns the order number. */
export async function placeOrder(_paymentId: string): Promise<string> {
  const address = getSelectedAddress();
  const { lines, canOrder } = await checkCart();
  if (!address || !canOrder) throw new Error('An address and items that we have are needed');
  await wait(1200);
  // First, so that when this fails there is no order while the cart is still full.
  await emptyCart();

  const now = Date.now();
  const number = String(now).slice(-10);
  const orders = lines.map(
    ({ productId, size, quantity }, index): Order => ({
      productId,
      size,
      quantity,
      id: `${number}-${index}`,
      number,
      status: 'PLACED',
      times: { PLACED: now },
      arrivesAt: dayFromNow(3, 14),
      deliverTo: copyAddress(address),
    }),
  );
  store.set([...orders, ...store.get()]);
  notify({
    category: 'SHIPMENTS',
    title: 'Order placed',
    text: `We have your order #${number}. We will tell you when it is on the way.`,
    link: '/orders',
  });
  return number;
}

/** An order can be cancelled only until it leaves for delivery. */
export const canCancel = (order: Order) => order.status === 'PLACED' || order.status === 'READY';

/** Still on its way, or being exchanged or returned. */
export const isOngoing = (order: Order) =>
  order.request ? order.request.expectedAt > Date.now() : order.status !== 'DELIVERED' && order.status !== 'CANCELLED';

/** Return and exchange are possible for 7 days after delivery. */
export const canSendBack = (order: Order) =>
  !order.request && !!order.times.DELIVERED && Date.now() - order.times.DELIVERED < RETURN_DAYS * DAY;

export async function cancelOrder(id: string, _reason: string): Promise<void> {
  await wait(600);
  change(id, { status: 'CANCELLED' });
  notify({
    category: 'SHIPMENTS',
    title: 'Order cancelled',
    text: 'Anything you paid goes back the way you paid it.',
    link: { pathname: '/order/[id]', params: { id } },
  });
}

export async function requestReturn(id: string, reason: string): Promise<void> {
  await wait(600);
  change(id, { request: { type: 'RETURN', at: Date.now(), expectedAt: dayFromNow(2, 14), reason } });
}

export async function requestExchange(id: string, newSize: string): Promise<void> {
  await wait(600);
  change(id, { request: { type: 'EXCHANGE', at: Date.now(), expectedAt: dayFromNow(4, 14), newSize } });
}
