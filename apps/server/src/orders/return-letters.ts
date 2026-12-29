import { dollars } from '../cart/bill.js';
import type { OrderEvent, Recipient } from './email-queue.js';
import { bankTime, day, goodbye, hello, type Letter, letter, type LetterOrder, name, place } from './letters.js';

/** What the emails tell about an exchange or return, as it is at the moment of sending. */
export type LetterRequest = {
  number: string;
  type: 'RETURN' | 'EXCHANGE';
  reason: string | null;
  itemId: string;
  newSku: string | null;
  newSize: string | null;
  expectedAt: Date;
  /** In cents. */
  refund: number;
  pickupAt: Date | null;
  receivedAt: Date | null;
  sentAt: Date | null;
  finishedAt: Date | null;
  withdrawnAt: Date | null;
  rejectedAt: Date | null;
  rejectReason: string | null;
};

/** Like writeLetter, for exchanges and returns. */
export function writeReturnLetter(event: OrderEvent, to: Recipient, order: LetterOrder, request: LetterRequest): Letter | undefined {
  const item = order.items.find(({ id }) => id === request.itemId);
  if (!item) return undefined;
  const isReturn = request.type === 'RETURN';
  const what = isReturn ? 'return' : 'exchange';
  const product = `${item.quantity} x ${name(item)}`;
  const money = dollars(request.refund);
  /** "$17 back in cash" */
  const back = `${money} back ${order.paidOnline ? 'the same way you paid' : 'in cash'}`;
  const stopped = request.withdrawnAt ?? request.rejectedAt;
  const toCustomer = (subject: string, ...parts: string[]) => letter(subject, [hello(order), ...parts, goodbye]);

  if (to === 'SHOP') {
    if (event === 'WITHDRAWN') {
      return letter(`Stopped: ${what} ${request.number}`, [
        `The customer keeps ${item.quantity} x ${item.sku} (order ${order.number}). There is nothing to pick up.`,
      ]);
    }
    if (stopped) return undefined;
    return letter(`New ${what} ${request.number}`, [
      `The customer wants to ${what} ${item.quantity} x ${item.sku} (${name(item)}) from order ${order.number}.`,
      isReturn ? `Reason: ${reasons[request.reason ?? '']}` : `New size: ${request.newSku}. It is already kept apart for this customer.`,
      `Pick it up at:\n${place(order)}`,
      isReturn ? `If it is fine, give ${money} back${order.paidOnline ? ' with the next step: the server does it online' : ' in cash'}.` : 'If it is fine, send the new size.',
      `When the courier leaves, run: npm run orders -- ${request.number} pickup`,
    ]);
  }

  switch (event) {
    case 'REQUESTED':
      if (stopped) return undefined;
      return toCustomer(
        `Your ${what} request for ${item.title}`,
        `We got your request to ${what} ${product} from order ${order.number}.`,
        isReturn
          ? `We expect to pick it up on ${day(request.expectedAt)}. After we have checked it, we give you ${back}.`
          : `We keep size ${request.newSize} apart for you, and expect to deliver it on ${day(request.expectedAt)}. We pick up the old one first.`,
        `We pick it up at:\n${place(order)}`,
        'Please pack it well, with everything that came with it. Did you change your mind? You can stop the request in the app until our courier leaves.',
      );
    case 'PICKUP':
      if (stopped || request.receivedAt) return undefined;
      return toCustomer(`We are coming to pick up ${item.title}`, `Our courier is on the way to pick up ${product}. Please have it packed and ready.`);
    case 'RECEIVED':
      if (stopped || request.sentAt || request.finishedAt) return undefined;
      return toCustomer(
        `We received ${item.title}`,
        `${product} is back with us. We will check it now.`,
        isReturn ? `If everything is fine, you get ${back}.` : `If everything is fine, we send you size ${request.newSize}.`,
      );
    case 'SENT':
      if (request.finishedAt) return undefined;
      return toCustomer(
        `Size ${request.newSize} is on its way`,
        `We sent you ${item.quantity} x ${item.title}, size ${request.newSize}. You do not have to pay anything.`,
      );
    case 'FINISHED':
      return isReturn
        ? toCustomer(
            `You ${order.paidOnline ? 'get' : 'got'} ${money} back`,
            `We gave you ${back} for ${product}. Your return is finished.`,
            ...(order.paidOnline ? [bankTime] : []),
            notRight,
          )
        : toCustomer('Your exchange is finished', `Your ${item.title} in size ${request.newSize} was delivered. We hope it fits!`, notRight);
    case 'REJECTED':
      return toCustomer(
        `We cannot accept your ${what}`,
        `We looked at your request to ${what} ${product}, but we cannot accept it. The reason: ${request.rejectReason}`,
        ...(request.receivedAt ? ['We will bring the item back to you.'] : []),
        'Do you have a question? Please reply to this email.',
      );
    default:
      return undefined;
  }
}

const notRight = 'Is this not right? Please reply to this email.';
const reasons: Record<string, string> = {
  DOES_NOT_FIT: 'it does not fit',
  NOT_AS_DESCRIBED: 'it is not as described',
  FAULTY: 'it is damaged or faulty',
  CHANGED_MIND: 'they changed their mind',
};
