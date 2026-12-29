import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

import { Mailer } from '../mail/mailer.js';
import type { OrderEvent, Recipient } from './email-queue.js';
import { type LetterOrder, writeLetter } from './letters.js';
import { refundOf, summarise } from './orders.service.js';
import { type LetterRequest, writeReturnLetter } from './return-letters.js';

/** Where the emails for the shop go. */
export const SHOP_EMAIL = Symbol('SHOP_EMAIL');

const LOOK_EVERY_MS = 5000;
/** How many minutes to wait after each failed try. After the last one we give up: about a day in all. */
const WAIT_MINUTES = [1, 5, 30, 120, 480, 840];

type Waiting = { id: string; orderId: string; itemId: string | null; requestId: string | null; event: OrderEvent; recipient: Recipient; attempts: number };

/** Sends the waiting order emails in the background, also those that the shop command wrote down. */
@Injectable()
export class EmailSender implements OnModuleDestroy {
  private readonly logger = new Logger('Order emails');
  private timer?: NodeJS.Timeout;
  private round?: Promise<void>;
  private stopping = false;

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly mailer: Mailer,
    @Inject(SHOP_EMAIL) private readonly shopEmail: string,
  ) {}

  /** Only the real server does this. The tests call sendWaiting themselves. */
  start() {
    this.timer ??= setInterval(() => {
      // Never two rounds at once.
      this.round ??= this.sendWaiting()
        .catch((error) => this.logger.error(`Could not look for emails: ${error instanceof Error ? error.message : error}`))
        .finally(() => (this.round = undefined));
    }, LOOK_EVERY_MS);
  }

  /** Before the server stops, it finishes the email it is busy with. */
  async onModuleDestroy() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.stopping = true;
    await this.round;
  }

  /** Sends everything that is due. Stops at a failure, because the next one would probably fail too. */
  async sendWaiting() {
    while (!this.stopping && (await this.sendNext()));
  }

  private async sendNext(): Promise<boolean> {
    // Taking an email also sets its next try. So two servers never take the same one, and when this
    // server stops halfway, the email is tried again. It could then arrive twice, which beats never.
    const { rows } = await this.pool.query<Waiting>(
      `UPDATE order_emails SET attempts = attempts + 1,
              next_try_at = now() + make_interval(mins => ($1::int[])[least(attempts + 1, $2)])
       WHERE id = (SELECT id FROM order_emails WHERE next_try_at <= now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
       RETURNING id, order_id AS "orderId", item_id AS "itemId", request_id AS "requestId", event, recipient, attempts`,
      [WAIT_MINUTES, WAIT_MINUTES.length],
    );
    const email = rows[0];
    if (!email) return false;

    const order = await this.readOrder(email.orderId);
    const request = email.requestId ? await this.readRequest(email.requestId) : undefined;
    const letter =
      order &&
      (request
        ? writeReturnLetter(email.event, email.recipient, order, request)
        : writeLetter(email.event, email.recipient, order, email.itemId));
    // Someone who deleted their account has no email address here any more.
    const to = email.recipient === 'SHOP' ? this.shopEmail : order?.customerEmail;
    if (letter && to) {
      try {
        await this.mailer.send({ to, ...letter });
      } catch {
        // The mailer already wrote the reason in the log.
        if (email.attempts > WAIT_MINUTES.length) {
          await this.finish(email.id, false);
          this.logger.error(`Gave up on the ${email.event} email of ${order.number} to the ${email.recipient.toLowerCase()}.`);
        }
        return false;
      }
    }
    await this.finish(email.id, Boolean(letter && to));
    return true;
  }

  private finish(id: string, sent: boolean) {
    return this.pool.query(
      'UPDATE order_emails SET next_try_at = NULL, sent_at = CASE WHEN $2::boolean THEN now() END WHERE id = $1',
      [id, sent],
    );
  }

  private async readRequest(id: string): Promise<LetterRequest | undefined> {
    const { rows } = await this.pool.query<
      Omit<LetterRequest, 'refund'> & { price: number; quantity: number; discount: number; tax: number }
    >(
      `SELECT r.number, r.type, r.reason, r.item_id AS "itemId", r.new_sku AS "newSku", r.new_size AS "newSize",
              r.expected_at AS "expectedAt", r.pickup_at AS "pickupAt", r.received_at AS "receivedAt",
              r.sent_at AS "sentAt", r.finished_at AS "finishedAt", r.withdrawn_at AS "withdrawnAt",
              r.rejected_at AS "rejectedAt", r.reject_reason AS "rejectReason",
              i.unit_price_minor AS price, i.quantity, i.discount_minor AS discount, i.tax_minor AS tax
       FROM return_requests r JOIN order_items i ON i.id = r.item_id WHERE r.id = $1`,
      [id],
    );
    return rows[0] && { ...rows[0], refund: refundOf(rows[0]) };
  }

  private async readOrder(id: string): Promise<(LetterOrder & { customerEmail: string | null }) | undefined> {
    const orders = await this.pool.query<
      Omit<LetterOrder, 'items' | 'summary'> & { customerEmail: string | null; shipping: number }
    >(
      `SELECT o.number, o.payment_method = 'ONLINE' AS "paidOnline", u.email AS "customerEmail", u.full_name AS "customerName", o.recipient, o.phone,
              concat_ws(', ', o.street, o.city, o.state, o.postal_code, o.country) AS address,
              o.arrives_at AS "arrivesAt", o.ready_at AS "readyAt", o.out_for_delivery_at AS "outForDeliveryAt",
              o.delivered_at AS "deliveredAt", o.shipping_minor AS shipping
       FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.id = $1`,
      [id],
    );
    if (!orders.rows[0]) return undefined;
    const { shipping, ...order } = orders.rows[0];
    const { rows } = await this.pool.query<{
      id: string; title: string; size: string | null; sku: string; quantity: number;
      price: number; discount: number; tax: number; cancelledAt: Date | null; refund: number | null;
    }>(
      `SELECT id, title, size, sku, quantity, unit_price_minor AS price, discount_minor AS discount,
              tax_minor AS tax, cancelled_at AS "cancelledAt",
              (SELECT amount_minor FROM refunds WHERE item_id = order_items.id AND reason = 'CANCELLED') AS refund
       FROM order_items WHERE order_id = $1 ORDER BY id`,
      [id],
    );
    const bill = summarise(shipping, rows);
    return {
      ...order,
      items: rows.map(({ price, discount: _, tax: __, cancelledAt, ...item }) => ({
        ...item,
        lineTotal: price * item.quantity,
        cancelled: cancelledAt !== null,
      })),
      summary: {
        itemTotal: bill.itemTotal.amount,
        shipping: bill.shipping.amount,
        discount: bill.discount.amount,
        tax: bill.tax.amount,
        total: bill.total.amount,
      },
    };
  }
}
