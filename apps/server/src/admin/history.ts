import type { Pool, PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

/** Writes down who changed what. Without a staff id, the change came from the command "npm run orders". */
export const addHistory = (db: PoolClient, staffId: string | undefined, subject: string, change: string) =>
  db.query('INSERT INTO shop_history (id, user_id, source, subject, change) VALUES ($1, $2, $3, $4, $5)', [
    uuid(),
    staffId,
    staffId ? 'PAGE' : 'COMMAND',
    subject,
    change,
  ]);

export async function readHistory(pool: Pool) {
  const { rows } = await pool.query(
    `SELECT h.id, h.source, h.subject, h.change, h.created_at AS "createdAt", u.full_name AS name
     FROM shop_history h LEFT JOIN users u ON u.id = h.user_id
     ORDER BY h.created_at DESC, h.id DESC LIMIT 200`,
  );
  return { items: rows };
}
