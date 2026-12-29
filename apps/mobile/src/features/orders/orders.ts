import type { ImageProps } from 'expo-image';
import { useEffect } from 'react';

import { photoAddress } from '@/api/client';
import { loadCart } from '@/features/cart/cart';
import { type Address, addressLines, addressTitle } from '@/features/checkout/addresses';
import { inboxStore } from '@/features/inbox/inbox';
import { money } from '@/utils/money';
import { createServerStore } from '@/utils/serverStore';

/**
 * The orders on the server (/v1/orders), with their exchanges and returns.
 * An order on the server is one parcel. The screens show each product in it as a card of its own.
 */
export type OrderStep = 'PLACED' | 'READY' | 'OUT_FOR_DELIVERY' | 'DELIVERED';
export type RequestType = 'EXCHANGE' | 'RETURN';

export type Order = {
  /** One product in the parcel. */
  id: string;
  number: string;
  productId: string;
  /** As it was when it was ordered. */
  title: string;
  image?: ImageProps['source'];
  size?: string;
  quantity: number;
  status: OrderStep | 'CANCELLED';
  /** When each finished step happened. */
  times: Partial<Record<OrderStep, number>>;
  /** Expected delivery. */
  arrivesAt: number;
  /** A copy, so editing a saved address later does not change old orders. */
  deliverTo: { label: string; title: string; lines: string };
  /** Then there is nothing to pay at the door, and money goes back the same way. */
  paidOnline: boolean;
  parcel: {
    /** Made up by the app when ordering. */
    key: string;
    /** For everything in the parcel that is not cancelled, in dollars. */
    toPay: number;
    /** How many products in it are not cancelled. */
    products: number;
  };
  /** What a return gives back, in dollars. */
  refund: number;
  /** Until then it can be exchanged or returned. */
  returnUntil?: number;
  /** Set after asking to exchange or return it. */
  request?: SendBack;
};

export type RequestStatus = 'REQUESTED' | 'PICKUP' | 'RECEIVED' | 'SENT' | 'FINISHED' | 'REJECTED';
export type SendBack = {
  type: RequestType;
  status: RequestStatus;
  at: number;
  /** When we come to pick up a return, or bring the new size of an exchange. */
  expectedAt: number;
  newSize?: string;
  refund: number;
  paidOnline: boolean;
  /** Why the shop did not accept it. */
  rejectReason?: string;
};

export const orderSteps: Record<OrderStep, { title: string; text: string }> = {
  PLACED: { title: 'Order placed', text: 'Your package is waiting to leave' },
  READY: { title: 'Ready to deliver', text: 'Your item has been picked. Soon it will be out for delivery' },
  OUT_FOR_DELIVERY: { title: 'Out for delivery', text: 'Your item is out for delivery by our courier partner.' },
  DELIVERED: { title: 'Order delivered', text: 'Your order has arrived' },
};
export const stepOrder = Object.keys(orderSteps) as OrderStep[];

type ServerOrder = {
  number: string;
  orderKey: string;
  paymentMethod: 'COD' | 'ONLINE';
  address: Omit<Address, 'id' | 'selected'>;
  placedAt: string;
  readyAt: string | null;
  outForDeliveryAt: string | null;
  deliveredAt: string | null;
  arrivesAt: string;
  items: {
    id: string;
    productId: string;
    title: string;
    size: string | null;
    photo: string | null;
    quantity: number;
    cancelledAt: string | null;
    /** In cents. */
    refund: { amount: number };
    returnUntil: string | null;
    request: ServerRequest | null;
  }[];
  /** In cents. */
  summary: { total: { amount: number } };
};

type ServerRequest = {
  type: RequestType;
  newSize: string | null;
  expectedAt: string;
  requestedAt: string;
  pickupAt: string | null;
  receivedAt: string | null;
  sentAt: string | null;
  finishedAt: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
};

function toRequest(request: ServerRequest, refund: number, paidOnline: boolean): SendBack {
  const status =
    (request.rejectedAt && 'REJECTED') ||
    (request.finishedAt && 'FINISHED') ||
    (request.sentAt && 'SENT') ||
    (request.receivedAt && 'RECEIVED') ||
    (request.pickupAt && 'PICKUP') ||
    'REQUESTED';
  return {
    type: request.type,
    status,
    at: Date.parse(request.requestedAt),
    expectedAt: Date.parse(request.expectedAt),
    newSize: request.newSize ?? undefined,
    refund,
    paidOnline,
    rejectReason: request.rejectReason ?? undefined,
  };
}

function toOrders({ number, orderKey, address, arrivesAt, items, summary, ...order }: ServerOrder): Order[] {
  const steps = [order.placedAt, order.readyAt, order.outForDeliveryAt, order.deliveredAt];
  /** The finished steps. A cancelled product stops where it was, also when the rest of the parcel goes on. */
  const timesUntil = (end: string | null) => {
    const times: Order['times'] = {};
    steps.forEach((time, index) => {
      if (time && (!end || Date.parse(time) <= Date.parse(end))) times[stepOrder[index]] = Date.parse(time);
    });
    return times;
  };
  const times = timesUntil(null);
  const status = stepOrder.findLast((step) => times[step]) ?? 'PLACED';
  const deliverTo = { label: address.label, title: addressTitle(address), lines: addressLines(address) };
  const paidOnline = order.paymentMethod === 'ONLINE';
  const products = items.filter((item) => !item.cancelledAt).length;

  return items.map(({ id, productId, title, size, photo, quantity, cancelledAt, refund, returnUntil, request }) => ({
    id,
    number,
    productId,
    title,
    size: size ?? undefined,
    image: photo ? { uri: photoAddress(photo) } : undefined,
    quantity,
    status: cancelledAt ? 'CANCELLED' : status,
    times: timesUntil(cancelledAt),
    arrivesAt: Date.parse(arrivesAt),
    deliverTo,
    paidOnline,
    parcel: { key: orderKey, toPay: summary.total.amount / 100, products },
    refund: refund.amount / 100,
    returnUntil: returnUntil ? Date.parse(returnUntil) : undefined,
    request: request ? toRequest(request, refund.amount / 100, paidOnline) : undefined,
  }));
}

export const orderStore = createServerStore('/orders', ({ items }: { items: ServerOrder[] }) => items.flatMap(toOrders));

const none: Order[] = [];

/** Newest first. Pages that cannot do without them use OrdersGate. */
export function useOrders(): Order[] {
  const { value: orders } = orderStore.useState();
  const missing = !orders;
  useEffect(() => {
    if (missing) void orderStore.load();
  }, [missing]);
  return orders ?? none;
}

/** For `placeOrder`. Keep the same one when trying again, and nobody gets two orders. */
export const newOrderKey = () =>
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/**
 * Orders everything in the cart, to be paid in cash at the door. `toPay` is the total the person saw.
 * Returns the order number. Throws an ApiProblem with a message for the person.
 */
export async function placeOrder(orderKey: string, addressId: string, toPay: number): Promise<string> {
  const orders = await orderStore.send('POST', '', {
    orderKey,
    addressId,
    paymentMethod: 'COD',
    expectedTotal: { amount: Math.round(toPay * 100), currency: 'USD' },
  });
  void loadCart(); // the server has emptied it
  void inboxStore.load(); // there is a message about it
  return orders.find((order) => order.parcel.key === orderKey)?.number ?? '';
}

/** An order can be cancelled only until it leaves for delivery. */
export const canCancel = (order: Order) => order.status === 'PLACED' || order.status === 'READY';

/** Still on its way, or being exchanged or returned. */
export const isOngoing = (order: Order) =>
  order.request
    ? order.request.status !== 'FINISHED' && order.request.status !== 'REJECTED'
    : order.status !== 'DELIVERED' && order.status !== 'CANCELLED';

export const cancelReasons = {
  'I changed my mind': 'CHANGED_MIND',
  'I found a better price': 'BETTER_PRICE',
  'It takes too long': 'TOO_SLOW',
  'I ordered by mistake': 'MISTAKE',
};
export type CancelReason = keyof typeof cancelReasons;

/** Cancels one product. Throws an ApiProblem with a message for the person. */
export async function cancelOrder(id: string, reason: CancelReason): Promise<void> {
  await orderStore.send('POST', `/items/${id}/cancel`, { reason: cancelReasons[reason] });
  void inboxStore.load(); // there is a message about it
}

/** Possible for some days after delivery. The server decides how many. */
export const canSendBack = (order: Order) => (order.returnUntil ?? 0) > Date.now();

export const returnReasons = {
  'Does not fit': 'DOES_NOT_FIT',
  'Not as described': 'NOT_AS_DESCRIBED',
  'Damaged or faulty': 'FAULTY',
  'I changed my mind': 'CHANGED_MIND',
};
export type ReturnReason = keyof typeof returnReasons;

/** These throw an ApiProblem with a message for the person. */
export async function requestReturn(id: string, reason: ReturnReason): Promise<void> {
  await orderStore.send('POST', `/items/${id}/return`, { reason: returnReasons[reason] });
}
/** `sizeId` is the id of the new size in the catalog. */
export async function requestExchange(id: string, sizeId?: string): Promise<void> {
  await orderStore.send('POST', `/items/${id}/exchange`, { variantId: sizeId });
}
/** Stops the exchange or return. Possible until the courier leaves to get the item. */
export async function keepItem(id: string): Promise<void> {
  await orderStore.send('POST', `/items/${id}/keep`, {});
}

/** "We give you $17 back …" */
export const backHow = (paidOnline: boolean) => (paidOnline ? 'the same way you paid' : 'in cash');
export const bankTime = 'Your bank can need 5 to 10 days to show it.';

/** What the screens say about how far an exchange or return is. */
export function requestText({ type, status, newSize, refund, paidOnline, rejectReason }: SendBack): { title: string; text: string } {
  const isReturn = type === 'RETURN';
  switch (status) {
    case 'REQUESTED':
      return { title: 'Waiting for pickup', text: 'We will send our agent to pick the item.' };
    case 'PICKUP':
      return { title: 'Out for pickup', text: 'Our agent is out to pick the item. Soon you will get a call from us.' };
    case 'RECEIVED':
      return {
        title: 'We have your item',
        text: isReturn
          ? `We are checking it. Then you get ${money(refund)} back ${backHow(paidOnline)}.`
          : `We are checking it. Then we send you size ${newSize}.`,
      };
    case 'SENT':
      return { title: 'New size on its way', text: `Size ${newSize} is out for delivery. You do not have to pay anything.` };
    case 'FINISHED':
      return isReturn
        ? { title: 'Money returned', text: paidOnline ? `We sent ${money(refund)} back. ${bankTime}` : `You got ${money(refund)} back in cash.` }
        : { title: 'Exchanged', text: `Your new size ${newSize} was delivered.` };
    case 'REJECTED':
      return { title: 'Not accepted', text: rejectReason ?? '' };
  }
}
