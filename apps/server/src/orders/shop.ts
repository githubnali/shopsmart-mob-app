import { Pool } from 'pg';

import { addHistory } from '../admin/history.js';
import { dollars } from '../cart/bill.js';
import { ApiError } from '../common/api-error.js';
import { loadEnvFile, readConfig } from '../config.js';
import { transaction } from '../database/transaction.js';
import { tellAbout } from './email-queue.js';
import { forgetAddresses, summarise } from './orders.service.js';
import { moveRequest, openRequests, rejectRequest } from './returns-shop.js';

/**
 * The steps of an order, for the shop page (src/admin) and for this command, which does the same without a browser:
 *   npm run orders                              shows the orders that are not delivered yet
 *   npm run orders -- SS-2612-4574574 ready     the parcel is packed (then: out, delivered)
 *   npm run orders -- SR-2612-4574574 pickup    the same for an exchange or return, see returns-shop.ts
 *   npm run orders -- SR-2612-4574574 reject "It was worn"
 */
const steps = {
  ready: { column: 'ready_at', after: 'placed_at', event: 'READY', text: 'ready to deliver' },
  out: { column: 'out_for_delivery_at', after: 'ready_at', event: 'OUT', text: 'out for delivery' },
  delivered: { column: 'delivered_at', after: 'out_for_delivery_at', event: 'DELIVERED', text: 'delivered' },
} as const;
type Step = keyof typeof steps;

/** Steps go one by one, because the customer sees each of them. */
export const moveOrder = (pool: Pool, number: string, step: string, staffId?: string) =>
  transaction(pool, async (db) => {
    if (!Object.hasOwn(steps, step)) throw new ApiError(422, 'UNKNOWN_STEP', `Unknown step "${step}". Use ready, out or delivered.`);
    const { column, after, event, text } = steps[step as Step];
    const { rows } = await db.query<{ id: string; done: boolean; possible: boolean }>(
      `SELECT id, ${column} IS NOT NULL AS done, ${after} IS NOT NULL AS possible FROM orders WHERE number = $1 FOR UPDATE`,
      [number],
    );
    const order = rows[0];
    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', `There is no order ${number}.`);
    if (order.done) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} is already ${text}.`);
    if (!order.possible) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} is not that far yet. The steps are: ready, out, delivered.`);
    const left = await db.query('SELECT 1 FROM order_items WHERE order_id = $1 AND cancelled_at IS NULL', [order.id]);
    if (!left.rowCount) throw new ApiError(409, 'STEP_NOT_POSSIBLE', `${number} was cancelled.`);
    await db.query(`UPDATE orders SET ${column} = now() WHERE id = $1`, [order.id]);
    await tellAbout(db, order.id, event); // the server sends it, as soon as it is running
    await addHistory(db, staffId, number, text);
    await forgetAddresses(db);
    return `${number} is now ${text}. The server emails the customer.`;
  });

type OpenItem = {
  number: string;
  status: string;
  shipping: number;
  paidOnline: boolean;
  address: string;
  sku: string;
  price: number;
  quantity: number;
  discount: number;
  tax: number;
  cancelledAt: null;
};

/** The orders that still have to be delivered, oldest first, with what to pack and how much cash to collect. */
export async function openOrders(pool: Pool): Promise<string[]> {
  const { rows } = await pool.query<OpenItem>(
    `SELECT o.number, o.shipping_minor AS shipping, o.payment_method = 'ONLINE' AS "paidOnline",
            CASE WHEN o.out_for_delivery_at IS NOT NULL THEN 'out for delivery'
                 WHEN o.ready_at IS NOT NULL THEN 'ready to deliver' ELSE 'NEW' END AS status,
            concat_ws(', ', o.recipient, o.phone, o.street, o.city, o.state, o.postal_code, o.country) AS address,
            i.sku, i.unit_price_minor AS price, i.quantity, i.discount_minor AS discount, i.tax_minor AS tax,
            NULL AS "cancelledAt"
     FROM orders o JOIN order_items i ON i.order_id = o.id
     WHERE o.delivered_at IS NULL AND i.cancelled_at IS NULL
     ORDER BY o.placed_at, o.id, i.id`,
  );
  return [...new Set(rows.map((row) => row.number))].map((number) => {
    const items = rows.filter((row) => row.number === number);
    const { status, address, shipping, paidOnline } = items[0]!;
    return [
      `${number}  ${status}  ${paidOnline ? 'already paid, collect nothing' : `collect ${dollars(summarise(shipping, items).total.amount)} in cash`}`,
      `  to: ${address}`,
      ...items.map((item) => `  ${item.quantity} x ${item.sku}`),
    ].join('\n');
  });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  loadEnvFile();
  const pool = new Pool({ connectionString: readConfig().databaseUrl });
  const [number, step = '', ...reason] = process.argv.slice(2);
  try {
    if (!number) {
      console.log((await openOrders(pool)).join('\n\n') || 'Nothing to deliver.');
      const requests = await openRequests(pool);
      if (requests.length) console.log(`\nEXCHANGES AND RETURNS\n\n${requests.join('\n\n')}`);
    } else if (!number.startsWith('SR-')) console.log(await moveOrder(pool, number, step));
    else if (step === 'reject') console.log(await rejectRequest(pool, number, reason.join(' ')));
    else console.log(await moveRequest(pool, number, step));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
