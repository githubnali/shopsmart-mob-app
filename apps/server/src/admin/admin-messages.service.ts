import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { notifyAll } from '../notifications/notify.js';
import { hideReview } from '../reviews/reviews.service.js';
import type { List, Message } from './admin.schema.js';
import { addHistory } from './history.js';

const PAGE_SIZE = 50;

/** What customers write (reviews), and what the shop writes to customers (messages behind the bell). */
@Injectable()
export class AdminMessagesService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  /** `todo` are the visible ones, `finished` the hidden ones. */
  async reviews({ show, search, page }: List) {
    const { rows } = await this.pool.query(
      `SELECT r.id, p.title, u.full_name AS name, r.stars, r.text, r.updated_at AS at, r.hidden_at IS NOT NULL AS hidden
       FROM reviews r JOIN products p ON p.id = r.product_id JOIN users u ON u.id = r.user_id
       WHERE CASE WHEN $3::text IS NULL THEN (r.hidden_at IS NOT NULL) = $4
                  ELSE strpos(lower(concat_ws(' ', p.title, u.full_name, r.text)), lower($3)) > 0 END
       ORDER BY r.updated_at DESC, r.id DESC LIMIT $1 OFFSET $2`,
      [PAGE_SIZE + 1, (page - 1) * PAGE_SIZE, search ?? null, show === 'finished'],
    );
    return { items: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE };
  }

  hideReview(staffId: string, id: string, hide: boolean) {
    return transaction(this.pool, async (db) => {
      const title = await hideReview(db, id, hide);
      await addHistory(db, staffId, title, hide ? 'review hidden' : 'review shown again');
      return { message: hide ? 'Customers no longer see this review.' : 'Customers see this review again.' };
    });
  }

  /** The same message for every customer who has this kind switched on. */
  send(staffId: string, { category, title, text, link }: Message) {
    return transaction(this.pool, async (db) => {
      if (link?.kind === 'PRODUCT' || link?.kind === 'CATEGORY') {
        const { rowCount } = await db.query(
          link.kind === 'PRODUCT' ? `SELECT 1 FROM products WHERE slug = $1 AND status = 'ACTIVE'` : 'SELECT 1 FROM categories WHERE slug = $1',
          [link.id],
        );
        if (!rowCount) throw new ApiError(422, 'LINK_NOT_FOUND', 'The page that should open does not exist. Choose another one.');
      }
      const { rows } = await db.query<{ id: string }>(`SELECT id FROM users WHERE status = 'ACTIVE'`);
      const sent = await notifyAll(db, rows.map((row) => row.id), { category, title, text, link: link ?? undefined });
      await addHistory(db, staffId, 'Message to customers', `"${title}", sent to ${sent}`);
      return { message: `Sent to ${sent} ${sent === 1 ? 'person' : 'people'}.` };
    });
  }
}
