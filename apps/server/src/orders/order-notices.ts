import type { PoolClient } from 'pg';

import { type Link, type Notice, notify } from '../notifications/notify.js';
import type { About, OrderEvent } from './email-queue.js';

type Row = { userId: string | null; number: string; itemId: string; title: string; kept: number; type: string | null; newSize: string | null };

/** The message behind the bell about an order. The same moments as the emails, but shorter. */
export async function notifyAboutOrder(db: PoolClient, orderId: string, event: OrderEvent, { itemId, requestId }: About) {
  const { rows } = await db.query<Row>(
    `SELECT o.user_id AS "userId", o.number, i.id AS "itemId", i.title, r.type, r.new_size AS "newSize",
            (SELECT count(*)::int FROM order_items WHERE order_id = o.id AND cancelled_at IS NULL) AS kept
     FROM orders o JOIN order_items i ON i.order_id = o.id LEFT JOIN return_requests r ON r.id = $3
     WHERE o.id = $1 AND CASE WHEN $3::uuid IS NOT NULL THEN i.id = r.item_id
                              WHEN $2::uuid IS NOT NULL THEN i.id = $2 ELSE i.cancelled_at IS NULL END
     ORDER BY i.id LIMIT 1`,
    [orderId, itemId, requestId],
  );
  const row = rows[0];
  const words = row && write(event, row);
  if (!row?.userId || !words) return; // the account was deleted, or there is nothing to tell
  const link: Link = requestId
    ? { kind: 'REQUEST', id: row.itemId }
    : itemId || row.kept === 1
      ? { kind: 'ORDER', id: row.itemId }
      : { kind: 'ORDERS' };
  await notify(db, row.userId, { category: 'SHIPMENTS', link, ...words });
}

function write(event: OrderEvent, { number, title, type, newSize }: Row): Pick<Notice, 'title' | 'text'> | undefined {
  const what = type === 'RETURN' ? 'return' : 'exchange';
  switch (event) {
    case 'PLACED':
      return { title: 'Order placed', text: `We have your order ${number}. We will tell you when it is on the way.` };
    case 'READY':
      return { title: 'Your order is packed', text: `Order ${number} will leave soon.` };
    case 'OUT':
      return { title: 'Out for delivery', text: `Order ${number} is on its way to you.` };
    case 'DELIVERED':
      return { title: 'Delivered', text: `Order ${number} has arrived. We hope you like it!` };
    case 'CANCELLED':
      return { title: 'Order cancelled', text: `${title} from order ${number} was cancelled, as you asked.` };
    case 'REQUESTED':
      return { title: `We got your ${what} request`, text: `Please pack ${title} well. We will come to pick it up.` };
    case 'PICKUP':
      return { title: 'Our courier is on the way', text: `Please have ${title} packed and ready.` };
    case 'RECEIVED':
      return { title: 'We have your item', text: `${title} is back with us. We will check it now.` };
    case 'SENT':
      return { title: 'New size on its way', text: `${title} in size ${newSize} is on its way to you.` };
    case 'FINISHED':
      return type === 'RETURN'
        ? { title: 'Your return is finished', text: `We gave you your money back for ${title}.` }
        : { title: 'Your exchange is finished', text: `${title} in size ${newSize} was delivered.` };
    case 'REJECTED':
      return { title: `We cannot accept your ${what}`, text: `Open it to see why we cannot take ${title} back.` };
    default:
      return undefined;
  }
}
