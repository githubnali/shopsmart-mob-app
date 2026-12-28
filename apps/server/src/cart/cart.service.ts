import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';

import { photoPath } from '../catalog/catalog.service.js';
import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { CURRENCY, makeBill, NO_COUPON, type Offer } from './bill.js';
import { type AddItem, MAX_QUANTITY } from './cart.schema.js';

const MAX_LINES = 50;

type LineRow = {
  variantId: string;
  productId: string;
  title: string;
  description: string;
  size: string | null;
  photo: string | null;
  price: number;
  quantity: number;
  stock: number;
};

const money = (amount: number) => ({ amount, currency: CURRENCY });

/** The cart of the person who is logged in. Every change gives the whole cart back, with a new bill. */
@Injectable()
export class CartService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  read(userId: string) {
    return readCart(this.pool, userId);
  }

  add(userId: string, { variantId, quantity }: AddItem) {
    return this.change(userId, async (db) => {
      const stock = await stockOf(db, variantId);
      if (stock === undefined) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'This product is no longer for sale.');

      const { rows } = await db.query<{ variant_id: string; quantity: number }>(
        'SELECT variant_id, quantity FROM cart_items WHERE user_id = $1',
        [userId],
      );
      const inCart = rows.find((row) => row.variant_id === variantId)?.quantity ?? 0;
      if (!inCart && rows.length >= MAX_LINES) {
        throw new ApiError(422, 'CART_FULL', 'Your cart is full. Remove something first.');
      }
      checkQuantity(inCart + quantity, stock, inCart);
      await db.query(
        `INSERT INTO cart_items (user_id, variant_id, quantity) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, variant_id) DO UPDATE SET quantity = excluded.quantity`,
        [userId, variantId, inCart + quantity],
      );
    });
  }

  setQuantity(userId: string, variantId: string, quantity: number) {
    return this.change(userId, async (db) => {
      const { rowCount } = await db.query(
        'UPDATE cart_items SET quantity = $3 WHERE user_id = $1 AND variant_id = $2',
        [userId, variantId, quantity],
      );
      if (!rowCount) throw new ApiError(404, 'NOT_IN_CART', 'This item is no longer in your cart.');
      checkQuantity(quantity, (await stockOf(db, variantId)) ?? 0); // an error here undoes the change above
    });
  }

  remove(userId: string, variantId: string) {
    return this.change(userId, async (db) => {
      await db.query('DELETE FROM cart_items WHERE user_id = $1 AND variant_id = $2', [userId, variantId]);
    });
  }

  /** Takes everything out, and forgets the chosen offer. */
  empty(userId: string) {
    return this.change(userId, async (db) => {
      await db.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
      await db.query('UPDATE carts SET coupon = NULL WHERE user_id = $1', [userId]);
    });
  }

  applyCoupon(userId: string, code: string) {
    return this.change(userId, async (db) => {
      const offer = (await readCart(db, userId)).offers.find((item) => item.code === code);
      if (!offer) throw new ApiError(422, 'COUPON_INVALID', 'We do not know this code. Please check it.');
      if (offer.reason) throw new ApiError(422, 'COUPON_NOT_ELIGIBLE', `${offer.reason}.`);
      await db.query('UPDATE carts SET coupon = $2 WHERE user_id = $1', [userId, code]);
    });
  }

  removeCoupon(userId: string) {
    return this.change(userId, async (db) => {
      await db.query('UPDATE carts SET coupon = $2 WHERE user_id = $1', [userId, NO_COUPON]);
    });
  }

  /** One change at a time for each person, so two quick taps cannot both use the same old quantity. */
  private change(userId: string, work: (db: PoolClient) => Promise<void>) {
    return transaction(this.pool, async (db) => {
      await db.query('INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
      await db.query('SELECT 1 FROM carts WHERE user_id = $1 FOR UPDATE', [userId]);
      await work(db);
      return readCart(db, userId);
    });
  }
}

/** How many we have, or undefined when it is not for sale. */
async function stockOf(db: PoolClient, variantId: string): Promise<number | undefined> {
  const { rows } = await db.query<{ stock: number }>(
    `SELECT v.stock_qty AS stock FROM product_variants v JOIN products p ON p.id = v.product_id
     WHERE v.id = $1 AND p.status = 'ACTIVE'`,
    [variantId],
  );
  return rows[0]?.stock;
}

function checkQuantity(wanted: number, stock: number, inCart = 0) {
  if (wanted > MAX_QUANTITY) {
    throw new ApiError(422, 'TOO_MANY', `You can buy at most ${MAX_QUANTITY} of one item.`);
  }
  if (wanted <= stock) return;
  const already = inCart ? ` You already have ${inCart} in your cart.` : '';
  const message = stock === 0 ? 'Sorry, this is sold out.' : `Sorry, we have only ${stock} left.${already}`;
  throw new ApiError(422, 'OUT_OF_STOCK', message, { maxQuantity: stock });
}

export async function readCart(db: Pool | PoolClient, userId: string) {
  const { rows } = await db.query<LineRow>(
    `SELECT v.id AS "variantId", p.slug AS "productId", p.title, p.description, v.size, p.price_minor AS price,
            i.quantity, CASE WHEN p.status = 'ACTIVE' THEN v.stock_qty ELSE 0 END AS stock,
            (SELECT file_name FROM product_photos WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS photo
     FROM cart_items i
     JOIN product_variants v ON v.id = i.variant_id
     JOIN products p ON p.id = v.product_id
     WHERE i.user_id = $1
     ORDER BY i.added_at, v.id`,
    [userId],
  );
  const choice = await db.query<{ coupon: string | null }>('SELECT coupon FROM carts WHERE user_id = $1', [userId]);
  // An order that was cancelled completely does not count, because then the offer was never used.
  const ordered = await db.query(
    `SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
     WHERE o.user_id = $1 AND i.cancelled_at IS NULL LIMIT 1`,
    [userId],
  );

  // What is sold out stays in the list, so the person sees what happened, but it is not in the bill.
  const itemTotal = rows.reduce((sum, row) => (row.stock > 0 ? sum + row.price * row.quantity : sum), 0);
  const bill = makeBill(itemTotal, choice.rows[0]?.coupon ?? null, ordered.rows.length > 0);

  return {
    items: rows.map(toLine),
    offers: bill.offers.map(toOffer),
    coupon: bill.coupon ? toOffer(bill.coupon) : null,
    summary: {
      itemTotal: money(bill.itemTotal),
      shipping: money(bill.shipping),
      discount: money(bill.discount),
      tax: money(bill.tax),
      total: money(bill.total),
    },
    canCheckout: rows.length > 0 && rows.every((row) => row.quantity <= row.stock),
  };
}

const toOffer = ({ saves, ...offer }: Offer) => ({ ...offer, saves: money(saves) });

function toLine({ photo, price, quantity, stock, ...line }: LineRow) {
  return {
    ...line,
    photo: photo && photoPath(photo),
    unitPrice: money(price),
    lineTotal: money(price * quantity),
    quantity,
    maxQuantity: Math.min(stock, MAX_QUANTITY),
    /** Stock can run out while something waits in a cart. */
    problem: stock === 0 ? 'SOLD_OUT' : quantity > stock ? 'NOT_ENOUGH' : null,
  };
}
