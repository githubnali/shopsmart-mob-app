import { randomInt } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { notLoggedIn } from '../auth/access-tokens.js';
import { CURRENCY, dollars } from '../cart/bill.js';
import { readCart } from '../cart/cart.service.js';
import { photoPath } from '../catalog/catalog.service.js';
import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { queueRefund } from '../payments/refund-queue.js';
import { tellAbout } from './email-queue.js';
import type { CancelItem, PlaceOrder, StartPayment } from './order.schema.js';
import { share } from './share.js';

/** MADE UP: decide the real one before launch. The parcel is promised for 2 PM, this many days later. */
const DELIVERY_DAYS = 3;
const SHOP_TIME_ZONE = 'Asia/Kolkata';
/** Exchanges and returns are possible for this long after delivery. */
export const RETURN_DAYS = 7;

/** For in a query: 2 PM in the shop's time zone, this many days from today. */
export const inDays = (days: number) =>
  `(date_trunc('day', now() AT TIME ZONE '${SHOP_TIME_ZONE}') + interval '${days} days 14 hours') AT TIME ZONE '${SHOP_TIME_ZONE}'`;

/** Such as SS-2612-4574574. Random, so nobody can tell from it how many orders we get. */
export const newNumber = (kind: 'SS' | 'SR') =>
  `${kind}-${new Date().toISOString().slice(2, 7).replace('-', '')}-${randomInt(1_000_000, 10_000_000)}`;

type OrderRow = {
  id: string;
  number: string;
  orderKey: string;
  paymentMethod: string;
  coupon: string | null;
  shipping: number;
  label: string;
  recipient: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  placedAt: Date;
  readyAt: Date | null;
  outForDeliveryAt: Date | null;
  deliveredAt: Date | null;
  arrivesAt: Date;
};

type ItemRow = {
  orderId: string;
  id: string;
  productId: string;
  title: string;
  size: string | null;
  photo: string | null;
  price: number;
  quantity: number;
  discount: number;
  tax: number;
  cancelledAt: Date | null;
};

/** An exchange or return. Withdrawn ones are left out, as if they never were. */
type RequestRow = {
  itemId: string;
  number: string;
  type: 'RETURN' | 'EXCHANGE';
  newSize: string | null;
  expectedAt: Date;
  requestedAt: Date;
  pickupAt: Date | null;
  receivedAt: Date | null;
  sentAt: Date | null;
  finishedAt: Date | null;
  rejectedAt: Date | null;
  rejectReason: string | null;
};

const money = (amount: number) => ({ amount, currency: CURRENCY });

/** The orders of the person who is logged in. Every change gives the whole list back, newest first. */
@Injectable()
export class OrdersService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  read(userId: string) {
    return readOrders(this.pool, userId);
  }

  place(userId: string, order: PlaceOrder) {
    return transaction(this.pool, async (db) => {
      await this.placeIn(db, userId, order, order.paymentMethod);
      return readOrders(db, userId);
    });
  }

  /**
   * Turns the cart into an order, and gives back its id. All of it happens, or nothing: an error anywhere undoes
   * every step. For ONLINE the money is already there, see payments.service.ts.
   */
  async placeIn(db: PoolClient, userId: string, { orderKey, addressId, expectedTotal }: StartPayment, paymentMethod: 'COD' | 'ONLINE'): Promise<string> {
    // 1. One order at a time for each person. The addresses and the cart cannot change meanwhile either.
    const user = await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!user.rowCount) throw notLoggedIn();
    await db.query('SELECT 1 FROM carts WHERE user_id = $1 FOR UPDATE', [userId]);

    // 2. A second tap, or a second try after the answer got lost: the order is already there.
    const before = await db.query<{ id: string }>('SELECT id FROM orders WHERE user_id = $1 AND order_key = $2', [userId, orderKey]);
    if (before.rows[0]) return before.rows[0].id;

    // 3. Hold the stock, so nobody else can buy the last one now. Always in the same order,
    //    so two people who buy the same things never wait for each other.
    await db.query(
      `SELECT 1 FROM product_variants WHERE id IN (SELECT variant_id FROM cart_items WHERE user_id = $1)
       ORDER BY id FOR UPDATE`,
      [userId],
    );

    // 4. Look at everything again. The app may be showing an old price or stock.
    const cart = await readCart(db, userId);
    checkCart(cart, expectedTotal.amount);
    const { shipping, discount, tax } = cart.summary;

    // 5. Save the order with a copy of the address and of each product.
    const orderId = await this.addOrder(db, [
      userId,
      orderKey,
      paymentMethod,
      cart.coupon?.code ?? null,
      shipping.amount,
      addressId,
    ]);
    const prices = cart.items.map((item) => item.lineTotal.amount);
    const discounts = share(discount.amount, prices);
    const taxes = share(tax.amount, prices);
    for (const [index, item] of cart.items.entries()) {
      await db.query(
        `INSERT INTO order_items (id, order_id, variant_id, product_slug, sku, title, size, photo,
                                  unit_price_minor, quantity, discount_minor, tax_minor)
         SELECT $1::uuid, $2::uuid, v.id, p.slug, v.sku, p.title, v.size,
                (SELECT file_name FROM product_photos WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1),
                $4::int, $5::int, $6::int, $7::int
         FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = $3`,
        [uuid(), orderId, item.variantId, item.unitPrice.amount, item.quantity, discounts[index], taxes[index]],
      );
    }

    // 6. Take it off the shelf, and empty the cart.
    await db.query(
      `UPDATE product_variants v SET stock_qty = v.stock_qty - i.quantity
       FROM cart_items i WHERE i.variant_id = v.id AND i.user_id = $1`,
      [userId],
    );
    await db.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
    await db.query('UPDATE carts SET coupon = NULL WHERE user_id = $1', [userId]);

    // 7. Tell the customer and the shop. The emails are sent a few seconds later.
    await tellAbout(db, orderId, 'PLACED');
    return orderId;
  }

  /** Cancels one product of an order and puts it back on the shelf. Possible until the parcel leaves. */
  cancel(userId: string, itemId: string, { reason }: CancelItem) {
    return transaction(this.pool, async (db) => {
      const { rows } = await db.query<{ id: string; gone: boolean; paidOnline: boolean; shipping: number }>(
        `SELECT id, payment_method = 'ONLINE' AS "paidOnline", shipping_minor AS shipping, out_for_delivery_at IS NOT NULL AS gone FROM orders
         WHERE user_id = $1 AND id = (SELECT order_id FROM order_items WHERE id = $2) FOR UPDATE`,
        [userId, itemId],
      );
      if (!rows[0]) throw new ApiError(404, 'ORDER_NOT_FOUND', 'We cannot find this order.');

      const cancelled = await db.query<{ variant_id: string | null; quantity: number }>(
        `UPDATE order_items SET cancelled_at = now(), cancel_reason = $2
         WHERE id = $1 AND cancelled_at IS NULL AND NOT $3::boolean RETURNING variant_id, quantity`,
        [itemId, reason, rows[0].gone],
      );
      const item = cancelled.rows[0];
      if (item) {
        await db.query('UPDATE product_variants SET stock_qty = stock_qty + $2 WHERE id = $1', [
          item.variant_id,
          item.quantity,
        ]);
        if (rows[0].paidOnline) await queueRefund(db, rows[0].id, itemId, 'CANCELLED', await this.nowCheaper(db, rows[0], itemId));
        await tellAbout(db, rows[0].id, 'CANCELLED', { itemId });
      } else if (rows[0].gone) {
        throw new ApiError(409, 'ORDER_NOT_CANCELLABLE', 'Your order has already left, so it can no longer be cancelled.');
      }
      // Otherwise it was cancelled before, e.g. by a second tap. The stock must not go back twice.
      return readOrders(db, userId);
    });
  }

  /** What the order costs less without this product. With the last one, the shipping is given back too. */
  private async nowCheaper(db: PoolClient, { id, shipping }: { id: string; shipping: number }, itemId: string): Promise<number> {
    const { rows } = await db.query<ItemRow>(
      `SELECT id, unit_price_minor AS price, quantity, discount_minor AS discount, tax_minor AS tax, cancelled_at AS "cancelledAt"
       FROM order_items WHERE order_id = $1`,
      [id],
    );
    const before = rows.map((item) => (item.id === itemId ? { ...item, cancelledAt: null } : item));
    return summarise(shipping, before).total.amount - summarise(shipping, rows).total.amount;
  }

  private async addOrder(db: PoolClient, values: unknown[]): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = uuid();
      const number = newNumber('SS');
      const address = values.at(-1);
      const { rowCount } = await db.query(
        `INSERT INTO orders (id, number, user_id, order_key, payment_method, coupon, shipping_minor, currency, arrives_at,
                             label, recipient, phone, street, city, state, postal_code, country)
         SELECT $1::uuid, $2, $3::uuid, $4::uuid, $5, $6, $7::int, '${CURRENCY}',
                ${inDays(DELIVERY_DAYS)},
                label, recipient, phone, street, city, state, postal_code, country
         FROM addresses WHERE id = $8 AND user_id = $3
         ON CONFLICT (number) DO NOTHING`,
        [id, number, ...values],
      );
      if (rowCount) return id;
      const found = await db.query('SELECT 1 FROM addresses WHERE id = $1 AND user_id = $2', [address, values[0]]);
      if (!found.rowCount) throw new ApiError(404, 'ADDRESS_NOT_FOUND', 'Please choose a delivery address.');
    }
    throw new Error('No free order number was found');
  }
}

/** Refuses a cart that cannot be ordered, or that costs something else than the person saw. */
export function checkCart(cart: Awaited<ReturnType<typeof readCart>>, expectedTotal: number) {
  if (!cart.items.length) throw new ApiError(422, 'CART_EMPTY', 'Your cart is empty.');
  if (!cart.canCheckout) {
    throw new ApiError(422, 'OUT_OF_STOCK', 'We no longer have everything in your cart. Please check your cart.');
  }
  const total = cart.summary.total.amount;
  if (total !== expectedTotal) {
    throw new ApiError(422, 'PRICE_CHANGED', `Your total has changed to ${dollars(total)}. Please check it and try again.`);
  }
}

/**
 * Forgets who the finished orders of deleted accounts went to. An order that is still on its way keeps
 * its address until it arrives, because otherwise we could not deliver it. The same goes for an exchange or return.
 */
export async function forgetAddresses(db: PoolClient) {
  await db.query(
    `UPDATE orders o SET label = NULL, recipient = NULL, phone = NULL, street = NULL, postal_code = NULL
     WHERE user_id IS NULL AND recipient IS NOT NULL
       AND (delivered_at IS NOT NULL
         OR NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = o.id AND cancelled_at IS NULL))
       AND NOT EXISTS (SELECT 1 FROM return_requests r JOIN order_items i ON i.id = r.item_id WHERE i.order_id = o.id
                         AND r.finished_at IS NULL AND r.withdrawn_at IS NULL AND r.rejected_at IS NULL)`,
  );
}

export async function readOrders(db: Pool | PoolClient, userId: string) {
  const orders = await db.query<OrderRow>(
    `SELECT id, number, order_key AS "orderKey", payment_method AS "paymentMethod", coupon, shipping_minor AS shipping,
            label, recipient, phone, street, city, state, postal_code AS "postalCode", country,
            placed_at AS "placedAt", ready_at AS "readyAt", out_for_delivery_at AS "outForDeliveryAt",
            delivered_at AS "deliveredAt", arrives_at AS "arrivesAt"
     FROM orders WHERE user_id = $1 ORDER BY placed_at DESC, id DESC`,
    [userId],
  );
  const items = await db.query<ItemRow>(
    `SELECT order_id AS "orderId", id, product_slug AS "productId", title, size, photo, unit_price_minor AS price,
            quantity, discount_minor AS discount, tax_minor AS tax, cancelled_at AS "cancelledAt"
     FROM order_items WHERE order_id = ANY($1) ORDER BY id`,
    [orders.rows.map((order) => order.id)],
  );
  const requests = await db.query<RequestRow>(
    `SELECT item_id AS "itemId", number, type, new_size AS "newSize", expected_at AS "expectedAt",
            requested_at AS "requestedAt", pickup_at AS "pickupAt", received_at AS "receivedAt", sent_at AS "sentAt",
            finished_at AS "finishedAt", rejected_at AS "rejectedAt", reject_reason AS "rejectReason"
     FROM return_requests WHERE withdrawn_at IS NULL AND item_id = ANY($1)`,
    [items.rows.map((item) => item.id)],
  );
  const requestOf = new Map(requests.rows.map(({ itemId, ...request }) => [itemId, request]));
  return {
    items: orders.rows.map((order) =>
      toOrder(order, items.rows.filter((item) => item.orderId === order.id), requestOf),
    ),
  };
}

function toOrder(row: OrderRow, items: ItemRow[], requestOf: Map<string, Omit<RequestRow, 'itemId'>>) {
  const { label, recipient, phone, street, city, state, postalCode, country, shipping, ...order } = row;
  return {
    ...order,
    address: { label, recipient, phone, street, city, state, postalCode, country },
    items: items.map(({ orderId: _, photo, price, discount, tax, ...item }) => ({
      ...item,
      photo: photo && photoPath(photo),
      unitPrice: money(price),
      lineTotal: money(price * item.quantity),
      /** What a return gives back. */
      refund: money(refundOf({ price, discount, tax, quantity: item.quantity })),
      /** Until then it can be exchanged or returned. Empty when it cannot. */
      returnUntil:
        order.deliveredAt && !item.cancelledAt && !requestOf.has(item.id)
          ? new Date(order.deliveredAt.getTime() + RETURN_DAYS * 86_400_000)
          : null,
      request: requestOf.get(item.id) ?? null,
    })),
    summary: summarise(shipping, items),
  };
}

/** What the customer paid for it. MADE UP: the shipping is not given back. Decide this before launch. */
export const refundOf = ({ price, quantity, discount, tax }: Pick<ItemRow, 'price' | 'quantity' | 'discount' | 'tax'>) =>
  price * quantity - discount + tax;

/** What the order costs, for the courier to collect unless it was paid online. Cancelled items are no longer part of it. */
export function summarise(shipping: number, items: Pick<ItemRow, 'price' | 'quantity' | 'discount' | 'tax' | 'cancelledAt'>[]) {
  const kept = items.filter((item) => !item.cancelledAt);
  const sum = (amount: (item: (typeof kept)[number]) => number) => kept.reduce((total, item) => total + amount(item), 0);
  const itemTotal = sum((item) => item.price * item.quantity);
  const discount = sum((item) => item.discount);
  const tax = sum((item) => item.tax);
  const toShip = kept.length ? shipping : 0;
  return {
    itemTotal: money(itemTotal),
    shipping: money(toShip),
    discount: money(discount),
    tax: money(tax),
    total: money(itemTotal + toShip - discount + tax),
  };
}
