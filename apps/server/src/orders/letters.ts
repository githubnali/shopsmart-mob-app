import { dollars } from '../cart/bill.js';
import type { Mail } from '../mail/mailer.js';
import type { OrderEvent, Recipient } from './email-queue.js';

/** What the emails tell about an order, as it is at the moment of sending. Amounts are in cents. */
export type LetterOrder = {
  number: string;
  /** Then there is nothing to collect, and money goes back the same way. */
  paidOnline: boolean;
  customerName: string | null;
  recipient: string | null;
  phone: string | null;
  address: string;
  arrivesAt: Date;
  readyAt: Date | null;
  outForDeliveryAt: Date | null;
  deliveredAt: Date | null;
  items: { id: string; title: string; size: string | null; sku: string; quantity: number; lineTotal: number; cancelled: boolean; /** Given back online for cancelling it. */ refund: number | null }[];
  summary: { itemTotal: number; shipping: number; discount: number; tax: number; total: number };
};

export type Letter = Omit<Mail, 'to'>;

/** Writes one email. Gives nothing when it would no longer be useful, e.g. "on its way" after it arrived. */
export function writeLetter(event: OrderEvent, to: Recipient, order: LetterOrder, itemId?: string | null): Letter | undefined {
  const { number, summary } = order;
  const kept = order.items.filter((item) => !item.cancelled);
  const cash = dollars(summary.total);

  if (event === 'CANCELLED') {
    const item = order.items.find(({ id }) => id === itemId);
    if (!item) return undefined;
    if (to === 'SHOP') {
      return letter(`Cancelled: ${item.sku} in order ${number}`, [
        `The customer cancelled ${item.quantity} x ${item.sku} (${name(item)}).`,
        kept.length
          ? `Take it out of the parcel. Still to pack:\n${kept.map(toPack).join('\n')}`
          : 'Nothing is left in this order. Do not send it.',
        kept.length > 0 && collect(order),
        item.refund && `The customer gets ${dollars(item.refund)} back online. You do not have to do anything for that.`,
        'It is already back in stock on the server.',
      ]);
    }
    return letter(`Cancelled: ${item.title}`, [
      hello(order),
      `We cancelled ${item.quantity} x ${name(item)} in your order ${number}, as you asked.`,
      kept.length
        ? `The rest is still coming.${order.paidOnline ? '' : ` You now pay ${cash} in cash when it arrives.`}`
        : `Nothing is left in this order${order.paidOnline ? '.' : ', so you do not have to pay anything.'}`,
      item.refund && `We give you ${dollars(item.refund)} back, the same way you paid. ${bankTime}`,
      goodbye,
    ]);
  }

  if (!kept.length) return undefined;

  if (to === 'SHOP') {
    return letter(`New order ${number}: ${order.paidOnline ? 'already paid' : `collect ${cash}`}`, [
      `Pack:\n${kept.map(toPack).join('\n')}`,
      `Send to:\n${place(order)}`,
      `Promised for ${day(order.arrivesAt)}.\n${collect(order)}`,
      `When it is packed, run: npm run orders -- ${number} ready`,
    ]);
  }

  switch (event) {
    case 'PLACED':
      return letter(`We got your order ${number}`, [
        hello(order),
        `Thank you for shopping with us. This is your order ${number}:`,
        kept.map((item) => `${item.quantity} x ${name(item)}: ${dollars(item.lineTotal)}`).join('\n'),
        [
          `Items: ${dollars(summary.itemTotal)}`,
          `Shipping: ${summary.shipping ? dollars(summary.shipping) : 'free'}`,
          summary.discount > 0 && `Offer: -${dollars(summary.discount)}`,
          `Tax: ${dollars(summary.tax)}`,
          `${order.paidOnline ? 'Paid online' : 'To pay in cash when it arrives'}: ${cash}`,
        ]
          .filter(Boolean)
          .join('\n'),
        `It goes to:\n${place(order)}`,
        `We expect it to arrive on ${day(order.arrivesAt)}. Until it leaves, you can cancel it in the app, under Orders.`,
        goodbye,
      ]);
    case 'READY':
      if (order.outForDeliveryAt) return undefined;
      return letter(`Your order ${number} is packed`, [
        hello(order),
        `Your order ${number} is packed and will leave soon. We expect it to arrive on ${day(order.arrivesAt)}.`,
        goodbye,
      ]);
    case 'OUT':
      if (order.deliveredAt) return undefined;
      return letter(`Your order ${number} is on its way`, [
        hello(order),
        `Your order ${number} is out for delivery.${order.paidOnline ? ' You have already paid.' : ` Please have ${cash} in cash ready.`}`,
        goodbye,
      ]);
    case 'DELIVERED':
      return letter(`Your order ${number} was delivered`, [
        hello(order),
        `Your order ${number} was delivered${order.paidOnline ? '' : `, and you paid ${cash} in cash`}. We hope you like it!`,
        'Did you not get it? Please reply to this email.',
        goodbye,
      ]);
    default:
      return undefined; // about an exchange or return, see return-letters.ts
  }
}

type Item = LetterOrder['items'][number];

export const bankTime = 'Your bank can need 5 to 10 days to show it.';
const collect = ({ paidOnline, summary }: LetterOrder) =>
  paidOnline ? 'It is already paid online. Collect nothing.' : `Collect ${dollars(summary.total)} in cash.`;
export const goodbye = 'Shopsmart';
export const hello = ({ customerName }: LetterOrder) => `Hi ${customerName ?? 'there'},`;
export const name = ({ title, size }: Item) => (size ? `${title}, size ${size}` : title);
const toPack = (item: Item) => `${item.quantity} x ${item.sku} (${name(item)})`;
export const place = ({ recipient, phone, address }: LetterOrder) => [recipient, address, phone].filter(Boolean).join('\n');

/** "Thursday, December 31", in the time zone of the shop. */
export const day = (date: Date) =>
  date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Asia/Kolkata' });

export const letter = (subject: string, parts: (string | false | 0 | null)[]): Letter => ({
  subject,
  text: parts.filter(Boolean).join('\n\n'),
});
