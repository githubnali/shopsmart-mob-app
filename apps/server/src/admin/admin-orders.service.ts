import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

import { CURRENCY } from '../cart/bill.js';
import { photoPath } from '../catalog/catalog.service.js';
import { refundOf, summarise } from '../orders/orders.service.js';
import { moveRequest, rejectRequest } from '../orders/returns-shop.js';
import { moveOrder } from '../orders/shop.js';
import type { List } from './admin.schema.js';

const PAGE_SIZE = 50;

/** An order that still has to be delivered. Cancelled products do not count. */
const ORDER_TODO = `(o.delivered_at IS NULL AND EXISTS
  (SELECT 1 FROM order_items WHERE order_id = o.id AND cancelled_at IS NULL))`;
const REQUEST_TODO = '(r.finished_at IS NULL AND r.withdrawn_at IS NULL AND r.rejected_at IS NULL)';
const ADDRESS = `o.recipient, o.phone, concat_ws(', ', o.street, o.city, o.state, o.postal_code, o.country) AS address`;

type OrderRow = {
  id: string; number: string; paidOnline: boolean; shipping: number; recipient: string | null; phone: string | null; address: string;
  placedAt: Date; arrivesAt: Date; readyAt: Date | null; outAt: Date | null; deliveredAt: Date | null;
};
type ItemRow = {
  orderId: string; title: string; size: string | null; sku: string; photo: string | null; quantity: number;
  price: number; discount: number; tax: number; cancelledAt: Date | null;
};
type RequestRow = Omit<ItemRow, 'orderId' | 'cancelledAt'> & {
  number: string; orderNumber: string; paidOnline: boolean; type: 'RETURN' | 'EXCHANGE'; reason: string | null; newSize: string | null;
  newSku: string | null; recipient: string | null; phone: string | null; address: string; requestedAt: Date;
  expectedAt: Date; pickupAt: Date | null; receivedAt: Date | null; sentAt: Date | null; finishedAt: Date | null;
  withdrawnAt: Date | null; rejectedAt: Date | null; rejectReason: string | null;
};

/** Orders, exchanges and returns of all customers. Only the shop page uses it. */
@Injectable()
export class AdminOrdersService {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  /** The numbers in the menu. */
  async toDo(): Promise<{ orders: number; requests: number }> {
    const { rows } = await this.pool.query(
      `SELECT (SELECT count(*)::int FROM orders o WHERE ${ORDER_TODO}) AS orders,
              (SELECT count(*)::int FROM return_requests r WHERE ${REQUEST_TODO}) AS requests`,
    );
    return rows[0];
  }

  async orders(list: List) {
    const { where, values } = filter(list, ORDER_TODO, ['o.number', 'o.recipient', 'o.phone']);
    // What waits longest comes first. In the finished ones, the newest.
    const direction = list.show === 'todo' && !list.search ? 'ASC' : 'DESC';
    const { rows } = await this.pool.query<OrderRow>(
      `SELECT o.id, o.number, o.payment_method = 'ONLINE' AS "paidOnline", o.shipping_minor AS shipping, ${ADDRESS}, o.placed_at AS "placedAt",
              o.arrives_at AS "arrivesAt", o.ready_at AS "readyAt", o.out_for_delivery_at AS "outAt",
              o.delivered_at AS "deliveredAt"
       FROM orders o WHERE ${where} ORDER BY o.placed_at ${direction}, o.id ${direction} LIMIT $1 OFFSET $2`,
      values,
    );
    const orders = rows.slice(0, PAGE_SIZE);
    const items = await this.pool.query<ItemRow>(
      `SELECT order_id AS "orderId", title, size, sku, photo, quantity, unit_price_minor AS price,
              discount_minor AS discount, tax_minor AS tax, cancelled_at AS "cancelledAt"
       FROM order_items WHERE order_id = ANY($1) ORDER BY id`,
      [orders.map((order) => order.id)],
    );
    return {
      items: orders.map((order) => toOrder(order, items.rows.filter((item) => item.orderId === order.id))),
      more: rows.length > PAGE_SIZE,
    };
  }

  async requests(list: List) {
    const { where, values } = filter(list, REQUEST_TODO, ['r.number', 'o.number', 'o.recipient', 'o.phone']);
    const direction = list.show === 'todo' && !list.search ? 'ASC' : 'DESC';
    const { rows } = await this.pool.query<RequestRow>(
      `SELECT r.number, o.number AS "orderNumber", o.payment_method = 'ONLINE' AS "paidOnline", r.type, r.reason, r.new_size AS "newSize", r.new_sku AS "newSku",
              ${ADDRESS}, i.title, i.size, i.sku, i.photo, i.quantity, i.unit_price_minor AS price,
              i.discount_minor AS discount, i.tax_minor AS tax, r.requested_at AS "requestedAt",
              r.expected_at AS "expectedAt", r.pickup_at AS "pickupAt", r.received_at AS "receivedAt",
              r.sent_at AS "sentAt", r.finished_at AS "finishedAt", r.withdrawn_at AS "withdrawnAt",
              r.rejected_at AS "rejectedAt", r.reject_reason AS "rejectReason"
       FROM return_requests r JOIN order_items i ON i.id = r.item_id JOIN orders o ON o.id = i.order_id
       WHERE ${where} ORDER BY r.requested_at ${direction}, r.id ${direction} LIMIT $1 OFFSET $2`,
      values,
    );
    return { items: rows.slice(0, PAGE_SIZE).map(toRequest), more: rows.length > PAGE_SIZE };
  }

  // The same functions as the command "npm run orders", so both always follow the same rules.
  async moveOrder(staffId: string, number: string, step: string) {
    return { message: await moveOrder(this.pool, number, step, staffId) };
  }

  async moveRequest(staffId: string, number: string, step: string) {
    return { message: await moveRequest(this.pool, number, step, staffId) };
  }

  async rejectRequest(staffId: string, number: string, reason: string) {
    return { message: await rejectRequest(this.pool, number, reason, staffId) };
  }
}

/** One more than fits on a page is read, to know whether there is a next page. */
function filter({ show, search, page }: List, todo: string, columns: string[]) {
  const values: unknown[] = [PAGE_SIZE + 1, (page - 1) * PAGE_SIZE];
  if (!search) return { where: show === 'todo' ? todo : `NOT ${todo}`, values };
  // % and _ mean "anything" in LIKE. Here they are ordinary characters.
  values.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
  return { where: `(${columns.map((column) => `${column} ILIKE $3`).join(' OR ')})`, values };
}

const thumbnail = (photo: string | null) => photo && photoPath(photo);

function toOrder({ id: _, shipping, ...order }: OrderRow, items: ItemRow[]) {
  const [status, nextStep] = items.every((item) => item.cancelledAt)
    ? ['CANCELLED', null]
    : order.deliveredAt
      ? ['DELIVERED', null]
      : order.outAt
        ? ['OUT', 'delivered']
        : order.readyAt
          ? ['READY', 'out']
          : ['NEW', 'ready'];
  return {
    ...order,
    status,
    nextStep,
    /** What the courier collects in cash, unless it was paid online. */
    total: summarise(shipping, items).total,
    items: items.map(({ title, size, sku, photo, quantity, cancelledAt }) => ({
      title, size, sku, quantity, photo: thumbnail(photo), cancelled: cancelledAt !== null,
    })),
  };
}

function toRequest({ price, discount, tax, photo, ...row }: RequestRow) {
  const isReturn = row.type === 'RETURN';
  const [status, nextStep] = row.rejectedAt
    ? ['REJECTED', null]
    : row.withdrawnAt
      ? ['WITHDRAWN', null]
      : row.finishedAt
        ? ['FINISHED', null]
        : row.sentAt
          ? ['SENT', 'delivered']
          : row.receivedAt
            ? ['RECEIVED', isReturn ? 'refunded' : 'sent']
            : row.pickupAt
              ? ['PICKUP', 'received']
              : ['NEW', 'pickup'];
  return {
    ...row,
    photo: thumbnail(photo),
    status,
    nextStep,
    canReject: nextStep !== null && !row.sentAt,
    refund: isReturn ? { amount: refundOf({ price, discount, tax, quantity: row.quantity }), currency: CURRENCY } : null,
  };
}
