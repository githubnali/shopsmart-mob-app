import type { PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { notifyAboutOrder } from './order-notices.js';

export type OrderEvent =
  | 'PLACED' | 'READY' | 'OUT' | 'DELIVERED' | 'CANCELLED'
  // About an exchange or return:
  | 'REQUESTED' | 'WITHDRAWN' | 'PICKUP' | 'RECEIVED' | 'SENT' | 'FINISHED' | 'REJECTED';
export type Recipient = 'CUSTOMER' | 'SHOP';

/** The shop only hears what it has to act on: it does the other steps itself. */
const recipients: Record<OrderEvent, Recipient[]> = {
  PLACED: ['CUSTOMER', 'SHOP'],
  READY: ['CUSTOMER'],
  OUT: ['CUSTOMER'],
  DELIVERED: ['CUSTOMER'],
  CANCELLED: ['CUSTOMER', 'SHOP'],
  REQUESTED: ['CUSTOMER', 'SHOP'],
  WITHDRAWN: ['SHOP'],
  PICKUP: ['CUSTOMER'],
  RECEIVED: ['CUSTOMER'],
  SENT: ['CUSTOMER'],
  FINISHED: ['CUSTOMER'],
  REJECTED: ['CUSTOMER'],
};

/** `itemId` is for CANCELLED, `requestId` for exchanges and returns. */
export type About = { itemId?: string; requestId?: string };

/**
 * Writes down which emails have to be sent, and puts a message behind the customer's bell. Always in the same transaction as the change itself,
 * so there is never a change without its email, or an email about something that was undone.
 */
export async function tellAbout(db: PoolClient, orderId: string, event: OrderEvent, about: About = {}) {
  const { itemId, requestId } = about;
  for (const recipient of recipients[event]) {
    await db.query('INSERT INTO order_emails (id, order_id, item_id, request_id, event, recipient) VALUES ($1, $2, $3, $4, $5, $6)', [
      uuid(),
      orderId,
      itemId,
      requestId,
      event,
      recipient,
    ]);
  }
  await notifyAboutOrder(db, orderId, event, about);
}
