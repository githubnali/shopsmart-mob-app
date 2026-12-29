import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { ApiError } from '../common/api-error.js';
import type { ReviewDetails } from './reviews.controller.js';

/** How many texts the app gets. The stars of all reviews count, also of older ones. */
const LATEST = 50;

type ReviewRow = { id: string; name: string; stars: number; text: string; at: Date; mine: boolean; hidden: boolean };

/** What buyers think of a product. Every change gives all reviews of that product back. */
@Injectable()
export class ReviewsService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  async read(userId: string, slug: string) {
    const productId = await this.findProduct(slug);
    const { rows } = await this.pool.query<{ stars: number; count: number }>(
      'SELECT stars, count(*)::int AS count FROM reviews WHERE product_id = $1 AND hidden_at IS NULL GROUP BY stars',
      [productId],
    );
    /** From 5 stars down to 1. */
    const spread = [5, 4, 3, 2, 1].map((stars) => rows.find((row) => row.stars === stars)?.count ?? 0);
    const count = spread.reduce((sum, number) => sum + number, 0);
    const total = spread.reduce((sum, number, index) => sum + number * (5 - index), 0);

    const reviews = await this.pool.query<ReviewRow>(
      `SELECT r.id, u.full_name AS name, r.stars, r.text, r.updated_at AS at, r.user_id = $2 AS mine,
              r.hidden_at IS NOT NULL AS hidden
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1 AND (r.user_id = $2 OR (r.hidden_at IS NULL AND r.text <> ''))
       ORDER BY mine DESC, r.updated_at DESC, r.id DESC LIMIT ${LATEST}`,
      [productId, userId],
    );
    const items = reviews.rows.map(({ mine: _, hidden: __, ...review }) => ({ ...review, name: shortName(review.name) }));
    const mine = reviews.rows[0]?.mine ? { ...items[0]!, hidden: reviews.rows[0].hidden } : null;
    return {
      rating: count ? { score: Math.round((total / count) * 10) / 10, count, spread } : null,
      /** Their own review, also when the shop has hidden it from others. */
      mine,
      /** Of other people. */
      items: mine ? items.slice(1) : items,
    };
  }

  /** Only for people who got the product from us, so nobody can praise or attack something they never had. */
  async save(userId: string, slug: string, { stars, text }: ReviewDetails) {
    const productId = await this.findProduct(slug);
    // A changed review stays hidden when the shop had hidden it. Otherwise one more letter would bring it back.
    const { rowCount } = await this.pool.query(
      `INSERT INTO reviews (id, product_id, user_id, stars, text)
       SELECT $1::uuid, $2::uuid, $3::uuid, $4::int, $5
       WHERE EXISTS (SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
                     WHERE o.user_id = $3 AND i.product_slug = $6 AND o.delivered_at IS NOT NULL AND i.cancelled_at IS NULL)
       ON CONFLICT (product_id, user_id) DO UPDATE SET stars = excluded.stars, text = excluded.text, updated_at = now()`,
      [uuid(), productId, userId, stars, text, slug],
    );
    if (!rowCount) throw new ApiError(403, 'NOT_BOUGHT', 'You can review a product after it is delivered.');
    return this.read(userId, slug);
  }

  async remove(userId: string, slug: string) {
    await this.pool.query('DELETE FROM reviews WHERE user_id = $1 AND product_id = (SELECT id FROM products WHERE slug = $2)', [
      userId,
      slug,
    ]);
    return this.read(userId, slug);
  }

  private async findProduct(slug: string): Promise<string> {
    const { rows } = await this.pool.query<{ id: string }>(`SELECT id FROM products WHERE slug = $1 AND status = 'ACTIVE'`, [slug]);
    if (!rows[0]) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'This product is no longer for sale.');
    return rows[0].id;
  }
}

/** Other people see only the first letter of the last name: "Kyle Garrick" is "Kyle G." */
export function shortName(fullName: string) {
  const [first = '', ...rest] = fullName.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${[...last][0]}.` : first;
}

/** For the shop page: hides a review, or shows it again. Gives back its product's title. */
export async function hideReview(db: PoolClient, id: string, hide: boolean): Promise<string> {
  const { rows } = await db.query<{ title: string }>(
    `UPDATE reviews r SET hidden_at = CASE WHEN $2::boolean THEN coalesce(r.hidden_at, now()) END
     FROM products p WHERE r.id = $1 AND p.id = r.product_id RETURNING p.title`,
    [id, hide],
  );
  if (!rows[0]) throw new ApiError(404, 'REVIEW_NOT_FOUND', 'This review was removed by the customer.');
  return rows[0].title;
}
