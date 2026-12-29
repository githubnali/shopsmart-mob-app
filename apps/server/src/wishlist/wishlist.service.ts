import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';

const MAX_ITEMS = 200;

/** The products someone marked with a heart. Every change gives the whole list back, the newest first. */
@Injectable()
export class WishlistService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  read(userId: string) {
    return readWishlist(this.pool, userId);
  }

  /** Adding something that is already there changes nothing, so sending it twice is safe. */
  add(userId: string, slug: string) {
    return transaction(this.pool, async (db) => {
      // One change at a time for each person, so that many at once cannot get past the limit.
      await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
      const { rows } = await db.query<{ id: string }>(`SELECT id FROM products WHERE slug = $1 AND status = 'ACTIVE'`, [slug]);
      if (!rows[0]) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'This product is no longer for sale.');

      await db.query('INSERT INTO wishlist_items (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, rows[0].id]);
      const wishlist = await readWishlist(db, userId);
      if (wishlist.items.length > MAX_ITEMS) {
        // Thrown inside the transaction, so the product is not added after all.
        throw new ApiError(422, 'WISHLIST_FULL', `Your wishlist can have at most ${MAX_ITEMS} products. Remove something first.`);
      }
      return wishlist;
    });
  }

  async remove(userId: string, slug: string) {
    await this.pool.query(
      'DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = (SELECT id FROM products WHERE slug = $2)',
      [userId, slug],
    );
    return this.read(userId);
  }
}

/**
 * Only the names in the address, such as "classic-blue-shirt". The app already has the rest from GET /products.
 * Products that are out of the shop are left out, but remembered: they come back when the product does.
 */
async function readWishlist(db: Pool | PoolClient, userId: string): Promise<{ items: string[] }> {
  const { rows } = await db.query<{ slug: string }>(
    `SELECT p.slug FROM wishlist_items w JOIN products p ON p.id = w.product_id
     WHERE w.user_id = $1 AND p.status = 'ACTIVE' ORDER BY w.created_at DESC, p.id`,
    [userId],
  );
  return { items: rows.map((row) => row.slug) };
}
