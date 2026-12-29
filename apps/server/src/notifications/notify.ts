import type { Pool, PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

export const CATEGORIES = ['ACCOUNT_ALERTS', 'SHIPMENTS', 'RECOMMENDATIONS', 'WAITLISTED_DEALS', 'SHOPPING', 'COMMUNITY'] as const;
export type Category = (typeof CATEGORIES)[number];

export type Link = { kind: 'ORDER' | 'ORDERS' | 'REQUEST' | 'PRODUCT' | 'CATEGORY' | 'OFFERS' | 'ACCOUNT'; id?: string };
export type Notice = { category: Category; title: string; text: string; link?: Link };

/**
 * Puts a message behind someone's bell, unless they switched off that kind. Use the transaction of the change it is
 * about, so there is never a message about something that was undone.
 */
export const notify = (db: Pool | PoolClient, userId: string, notice: Notice) => notifyAll(db, [userId], notice);

/** The same message for many people. Gives back how many got it. */
export async function notifyAll(db: Pool | PoolClient, userIds: string[], { category, title, text, link }: Notice): Promise<number> {
  const { rowCount } = await db.query(
    `INSERT INTO notifications (id, user_id, category, title, text, link_kind, link_id)
     SELECT person.id, person.user_id, $3, $4, $5, $6, $7
     FROM unnest($1::uuid[], $2::uuid[]) AS person(id, user_id)
     WHERE NOT EXISTS (SELECT 1 FROM muted_notifications m WHERE m.user_id = person.user_id AND m.category = $3)`,
    [userIds.map(() => uuid()), userIds, category, title, text, link?.kind, link?.id],
  );
  return rowCount ?? 0;
}
