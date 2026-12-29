import type { Pool, PoolClient } from 'pg';

import { addHistory } from '../admin/history.js';
import { dollars } from '../cart/bill.js';
import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { queueRefund } from '../payments/refund-queue.js';
import { type OrderEvent, tellAbout } from './email-queue.js';
import { forgetAddresses, refundOf } from './orders.service.js';
import { releaseNewSize } from './returns.service.js';

/** The steps of an exchange or return, for the shop page (src/admin) and for the command in shop.ts. */
type Type = 'RETURN' | 'EXCHANGE';
type Step = { column: string; after: string; event: OrderEvent; text: string; only?: Type; putBack?: Type };

const steps: Record<string, Step> = {
  pickup: { column: 'pickup_at', after: 'requested_at', event: 'PICKUP', text: 'out for pickup' },
  received: { column: 'received_at', after: 'pickup_at', event: 'RECEIVED', text: 'back in the shop' },
  refunded: { column: 'finished_at', after: 'received_at', event: 'FINISHED', text: 'refunded', only: 'RETURN', putBack: 'RETURN' },
  sent: { column: 'sent_at', after: 'received_at', event: 'SENT', text: 'sent in the new size', only: 'EXCHANGE', putBack: 'EXCHANGE' },
  delivered: { column: 'finished_at', after: 'sent_at', event: 'FINISHED', text: 'exchanged', only: 'EXCHANGE' },
};
const stepsOf = (type: Type) =>
  Object.keys(steps)
    .filter((name) => !steps[name]!.only || steps[name]!.only === type)
    .join(', ');

type Request = {
  id: string; orderId: string; itemId: string; paidOnline: boolean; price: number; quantity: number; discount: number; tax: number;
  type: Type; reason: string | null; stopped: boolean; sent: boolean;
};

async function lockRequest(db: PoolClient, number: string): Promise<Request> {
  // The order first, as everywhere else, so that a customer and the shop never wait for each other.
  await db.query(
    `SELECT 1 FROM orders WHERE id =
       (SELECT i.order_id FROM return_requests r JOIN order_items i ON i.id = r.item_id WHERE r.number = $1) FOR UPDATE`,
    [number],
  );
  const { rows } = await db.query<Request>(
    `SELECT r.id, i.order_id AS "orderId", i.id AS "itemId", o.payment_method = 'ONLINE' AS "paidOnline", i.unit_price_minor AS price,
            i.quantity, i.discount_minor AS discount, i.tax_minor AS tax, r.type, r.reason, r.sent_at IS NOT NULL AS sent,
            coalesce(r.withdrawn_at, r.rejected_at) IS NOT NULL AS stopped
     FROM return_requests r JOIN order_items i ON i.id = r.item_id JOIN orders o ON o.id = i.order_id WHERE r.number = $1`,
    [number],
  );
  if (!rows[0]) throw new ApiError(404, 'REQUEST_NOT_FOUND', `There is no request ${number}.`);
  if (rows[0].stopped) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} was stopped, so there is nothing to do.`);
  return rows[0];
}

export const moveRequest = (pool: Pool, number: string, name: string, staffId?: string) =>
  transaction(pool, async (db) => {
    const request = await lockRequest(db, number);
    const step = Object.hasOwn(steps, name) ? steps[name] : undefined;
    if (!step || (step.only && step.only !== request.type)) {
      throw new ApiError(422, 'UNKNOWN_STEP', `${number} is ${request.type === 'RETURN' ? 'a return' : 'an exchange'}. Use ${stepsOf(request.type)}, or reject.`);
    }
    const { rows } = await db.query<{ done: boolean; possible: boolean }>(
      `SELECT ${step.column} IS NOT NULL AS done, ${step.after} IS NOT NULL AS possible FROM return_requests WHERE id = $1`,
      [request.id],
    );
    if (rows[0]?.done) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} is already ${step.text}.`);
    if (!rows[0]?.possible) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} is not that far yet. The steps are: ${stepsOf(request.type)}.`);

    await db.query(`UPDATE return_requests SET ${step.column} = now() WHERE id = $1`, [request.id]);
    let stock = '';
    if (step.putBack && request.reason === 'FAULTY') stock = ' It was faulty, so it is not back in stock.';
    else if (step.putBack) {
      await db.query(
        `UPDATE product_variants v SET stock_qty = v.stock_qty + i.quantity
         FROM return_requests r JOIN order_items i ON i.id = r.item_id WHERE r.id = $1 AND v.id = i.variant_id`,
        [request.id],
      );
      stock = ' The old one is back in stock.';
    }
    const online = request.paidOnline && name === 'refunded';
    if (online) await queueRefund(db, request.orderId, request.itemId, 'RETURNED', refundOf(request));
    await tellAbout(db, request.orderId, step.event, { requestId: request.id });
    await addHistory(db, staffId, number, step.text);
    await forgetAddresses(db);
    return `${number} is now ${step.text}.${online ? ` ${dollars(refundOf(request))} goes back online.` : ''}${stock} The server emails the customer.`;
  });

/** The shop says no, for example because the product was worn. The customer gets the reason in an email. */
export const rejectRequest = (pool: Pool, number: string, reason: string, staffId?: string) =>
  transaction(pool, async (db) => {
    const request = await lockRequest(db, number);
    if (!reason.trim()) throw new ApiError(422, 'REASON_MISSING', `Say why, for example: npm run orders -- ${number} reject "It was worn"`);
    const { rowCount } = await db.query(
      `UPDATE return_requests SET rejected_at = now(), reject_reason = $2
       WHERE id = $1 AND finished_at IS NULL AND sent_at IS NULL`,
      [request.id, reason.trim()],
    );
    if (!rowCount) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} is too far to reject.`);
    await releaseNewSize(db, request.id);
    await tellAbout(db, request.orderId, 'REJECTED', { requestId: request.id });
    await addHistory(db, staffId, number, `rejected: ${reason.trim()}`);
    await forgetAddresses(db);
    return `${number} is rejected. The server emails the customer the reason.`;
  });

type OpenRequest = {
  number: string; orderNumber: string; type: Type; reason: string | null; newSku: string | null; sku: string;
  quantity: number; price: number; discount: number; tax: number; address: string;
  paidOnline: boolean; pickedUp: boolean; received: boolean; sent: boolean;
};

/** The requests that still need something from us, oldest first, with what to do next. */
export async function openRequests(pool: Pool): Promise<string[]> {
  const { rows } = await pool.query<OpenRequest>(
    `SELECT r.number, o.number AS "orderNumber", o.payment_method = 'ONLINE' AS "paidOnline", r.type, r.reason, r.new_sku AS "newSku", i.sku, i.quantity,
            i.unit_price_minor AS price, i.discount_minor AS discount, i.tax_minor AS tax,
            concat_ws(', ', o.recipient, o.phone, o.street, o.city, o.state, o.postal_code, o.country) AS address,
            r.pickup_at IS NOT NULL AS "pickedUp", r.received_at IS NOT NULL AS received, r.sent_at IS NOT NULL AS sent
     FROM return_requests r JOIN order_items i ON i.id = r.item_id JOIN orders o ON o.id = i.order_id
     WHERE r.finished_at IS NULL AND r.withdrawn_at IS NULL AND r.rejected_at IS NULL
     ORDER BY r.requested_at, r.id`,
  );
  return rows.map((row) => {
    const isReturn = row.type === 'RETURN';
    const old = `${row.quantity} x ${row.sku}`;
    const [status, todo, next] = !row.pickedUp
      ? ['NEW', `get ${old}`, 'pickup']
      : !row.received
        ? ['out for pickup', `wait for ${old}`, 'received']
        : isReturn
          ? ['back in the shop', `check it, then ${row.paidOnline ? `${dollars(refundOf(row))} goes back online by itself` : `give ${dollars(refundOf(row))} back in cash`}`, 'refunded']
          : !row.sent
            ? ['back in the shop', `check it, then send ${row.quantity} x ${row.newSku}`, 'sent']
            : ['new size sent', `wait until ${row.quantity} x ${row.newSku} arrives`, 'delivered'];
    return [
      `${row.number}  ${isReturn ? `return (${row.reason})` : `exchange for ${row.newSku}`}  ${status}  from order ${row.orderNumber}`,
      `  to do: ${todo}, then type: ${next}`,
      `  at: ${row.address}`,
    ].join('\n');
  });
}
