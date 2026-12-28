import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { queueEmails } from './email-queue.js';
import type { AskExchange, AskReturn } from './order.schema.js';
import { inDays, newNumber, readOrders, RETURN_DAYS } from './orders.service.js';

/** MADE UP: decide the real ones before launch. */
const PICKUP_DAYS = 2;
const EXCHANGE_DAYS = 4;

type Item = {
  orderId: string;
  delivered: boolean;
  inTime: boolean;
  cancelled: boolean;
  quantity: number;
  variantId: string | null;
  productSlug: string;
};
type NewSize = { id: string; sku: string; size: string };

const notFound = () => new ApiError(404, 'ORDER_NOT_FOUND', 'We cannot find this order.');

/** Sending a delivered product back, for the money or for another size. Every change gives all orders back. */
@Injectable()
export class ReturnsService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  askReturn(userId: string, itemId: string, { reason }: AskReturn) {
    return this.ask(userId, itemId, 'RETURN', (db, item) => this.save(db, item, itemId, reason));
  }

  askExchange(userId: string, itemId: string, { variantId }: AskExchange) {
    return this.ask(userId, itemId, 'EXCHANGE', async (db, item) => {
      // Keep the new size apart now, so nobody else can buy it while the old one is on its way to us.
      const { rows } = await db.query<NewSize>(
        `UPDATE product_variants v SET stock_qty = v.stock_qty - $2 FROM products p
         WHERE v.id = $1 AND p.id = v.product_id AND p.slug = $3 AND p.status = 'ACTIVE'
           AND v.size IS NOT NULL AND v.id IS DISTINCT FROM $4 AND v.stock_qty >= $2
         RETURNING v.id, v.sku, v.size`,
        [variantId, item.quantity, item.productSlug, item.variantId],
      );
      if (!rows[0]) {
        throw new ApiError(422, 'OUT_OF_STOCK', 'We do not have enough of this size right now. Choose another size or return it.');
      }
      await this.save(db, item, itemId, null, rows[0]);
    });
  }

  /** The customer keeps the product after all. Possible until the courier leaves to get it. */
  withdraw(userId: string, itemId: string) {
    return transaction(this.pool, async (db) => {
      const { orderId } = await lockItem(db, userId, itemId);
      const { rows } = await db.query<{ id: string }>(
        `UPDATE return_requests SET withdrawn_at = now()
         WHERE item_id = $1 AND withdrawn_at IS NULL AND rejected_at IS NULL AND pickup_at IS NULL RETURNING id`,
        [itemId],
      );
      if (rows[0]) {
        await releaseNewSize(db, rows[0].id);
        await queueEmails(db, orderId, 'WITHDRAWN', { requestId: rows[0].id });
      } else if (await openRequest(db, itemId)) {
        throw new ApiError(409, 'REQUEST_NOT_CANCELLABLE', 'It is too late to stop this request.');
      }
      // Otherwise it was stopped before, e.g. by a second tap.
      return readOrders(db, userId);
    });
  }

  /** Checks the rules, which are the same for a return and an exchange. */
  private ask(userId: string, itemId: string, type: string, save: (db: PoolClient, item: Item) => Promise<void>) {
    return transaction(this.pool, async (db) => {
      const item = await lockItem(db, userId, itemId);
      const existing = await openRequest(db, itemId);
      if (existing === type) return readOrders(db, userId); // a second tap
      if (existing) throw new ApiError(409, 'REQUEST_EXISTS', 'You already asked to exchange or return this item.');
      if (!item.delivered || item.cancelled) {
        throw new ApiError(409, 'NOT_DELIVERED', 'You can exchange or return an item once it is delivered.');
      }
      if (!item.inTime) {
        throw new ApiError(409, 'RETURN_TOO_LATE', `Exchanges and returns are possible for ${RETURN_DAYS} days after delivery.`);
      }
      await save(db, item);
      return readOrders(db, userId);
    });
  }

  private async save(db: PoolClient, item: Item, itemId: string, reason: string | null, newSize?: NewSize) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = uuid();
      const { rowCount } = await db.query(
        `INSERT INTO return_requests (id, number, item_id, type, reason, new_variant_id, new_sku, new_size, expected_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ${inDays(newSize ? EXCHANGE_DAYS : PICKUP_DAYS)})
         ON CONFLICT (number) DO NOTHING`,
        [id, newNumber('SR'), itemId, newSize ? 'EXCHANGE' : 'RETURN', reason, newSize?.id, newSize?.sku, newSize?.size],
      );
      if (rowCount) return queueEmails(db, item.orderId, 'REQUESTED', { requestId: id });
    }
    throw new Error('No free request number was found');
  }
}

/** Holds the order, so that two requests about it go one after the other. */
async function lockItem(db: PoolClient, userId: string, itemId: string): Promise<Item> {
  const { rows } = await db.query<Item>(
    `SELECT o.id AS "orderId", o.delivered_at IS NOT NULL AS delivered,
            coalesce(o.delivered_at > now() - interval '${RETURN_DAYS} days', false) AS "inTime",
            i.cancelled_at IS NOT NULL AS cancelled, i.quantity, i.variant_id AS "variantId", i.product_slug AS "productSlug"
     FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.id = $1 AND o.user_id = $2 FOR UPDATE OF o`,
    [itemId, userId],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

async function openRequest(db: PoolClient, itemId: string): Promise<string | undefined> {
  const { rows } = await db.query<{ type: string }>(
    'SELECT type FROM return_requests WHERE item_id = $1 AND withdrawn_at IS NULL',
    [itemId],
  );
  return rows[0]?.type;
}

/** Puts the size that was kept apart for an exchange back on the shelf. */
export const releaseNewSize = (db: PoolClient, requestId: string) =>
  db.query(
    `UPDATE product_variants v SET stock_qty = v.stock_qty + i.quantity
     FROM return_requests r JOIN order_items i ON i.id = r.item_id WHERE r.id = $1 AND v.id = r.new_variant_id`,
    [requestId],
  );
