import type { PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

export type RefundReason = 'CANCELLED' | 'RETURNED' | 'NO_ORDER';

/** Writes down money to give back, in the same transaction as its reason. PaymentsWorker sends it. */
export async function queueRefund(db: PoolClient, orderId: string, itemId: string, reason: RefundReason, amount: number) {
  if (amount <= 0) return;
  const { rowCount } = await db.query(
    `INSERT INTO refunds (id, payment_id, item_id, reason, amount_minor)
     SELECT $1::uuid, id, $3::uuid, $4, $5::int FROM payments WHERE order_id = $2`,
    [uuid(), orderId, itemId, reason, amount],
  );
  if (!rowCount) throw new Error(`There is no payment for order ${orderId}`); // undoes the cancelling or the return
}
