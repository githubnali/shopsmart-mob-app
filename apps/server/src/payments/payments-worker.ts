import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

import { dollars } from '../cart/bill.js';
import { Mailer } from '../mail/mailer.js';
import { SHOP_EMAIL } from '../orders/email-sender.js';
import { Gateway } from './gateway.js';
import { PaymentsService } from './payments.service.js';

const LOOK_EVERY_MS = 15_000;
/** How many minutes to wait after each failed try to give money back. After the last one, a person has to do it. */
const WAIT_MINUTES = [1, 5, 30, 120, 480, 1440];

/** In the background: gives money back, and looks for payments that we did not hear about. */
@Injectable()
export class PaymentsWorker implements OnModuleDestroy {
  private readonly logger = new Logger('Payments');
  private timer?: NodeJS.Timeout;
  private round?: Promise<void>;
  private stopping = false;

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly payments: PaymentsService,
    @Inject(Gateway) private readonly gateway: Gateway | null,
    private readonly mailer: Mailer,
    @Inject(SHOP_EMAIL) private readonly shopEmail: string,
  ) {}

  /** Only the real server does this. The tests call run themselves. */
  start() {
    this.timer ??= setInterval(() => {
      this.round ??= this.run()
        .catch((error) => this.logger.error(`Could not look for payments: ${error instanceof Error ? error.message : error}`))
        .finally(() => (this.round = undefined));
    }, LOOK_EVERY_MS);
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.stopping = true;
    await this.round;
  }

  async run() {
    if (!this.gateway) return;
    await this.payments.checkWaiting();
    while (!this.stopping && (await this.refundNext(this.gateway)));
  }

  private async refundNext(gateway: Gateway): Promise<boolean> {
    // Taking one also sets its next try, so two servers never take the same one. See email-sender.ts.
    const { rows } = await this.pool.query<{ id: string; amount: number; attempts: number; paymentId: string; orderNumber: string | null }>(
      `UPDATE refunds r SET attempts = r.attempts + 1,
              next_try_at = now() + make_interval(mins => ($1::int[])[least(r.attempts + 1, $2)])
       FROM payments p
       WHERE p.id = r.payment_id
         AND r.id = (SELECT r2.id FROM refunds r2 JOIN payments p2 ON p2.id = r2.payment_id
                     WHERE r2.next_try_at <= now() AND p2.account = $3 ORDER BY r2.id LIMIT 1 FOR UPDATE OF r2 SKIP LOCKED)
       RETURNING r.id, r.amount_minor AS amount, r.attempts, p.company_payment_id AS "paymentId",
                 (SELECT number FROM orders WHERE id = p.order_id) AS "orderNumber"`,
      [WAIT_MINUTES, WAIT_MINUTES.length, gateway.account],
    );
    const refund = rows[0];
    if (!refund) return false;
    try {
      const refundId = await gateway.refund({ paymentId: refund.paymentId, reference: refund.id, amount: refund.amount });
      await this.pool.query('UPDATE refunds SET done_at = now(), next_try_at = NULL, company_refund_id = $2 WHERE id = $1', [refund.id, refundId]);
    } catch {
      if (refund.attempts > WAIT_MINUTES.length) await this.giveUp(refund);
    }
    return true;
  }

  private async giveUp({ id, amount, paymentId, orderNumber }: { id: string; amount: number; paymentId: string; orderNumber: string | null }) {
    // First tell the shop. When that fails too, it stays in the list and is tried again.
    await this.mailer.send({
      to: this.shopEmail,
      subject: `Please give ${dollars(amount)} back yourself`,
      text:
        `The payment company did not accept a refund of ${dollars(amount)}${orderNumber ? ` for order ${orderNumber}` : ''}. ` +
        `Log in to its website, look for payment ${paymentId}, and give the money back there.`,
    });
    await this.pool.query('UPDATE refunds SET next_try_at = NULL WHERE id = $1', [id]);
    this.logger.error(`Gave up on refund ${id}. The shop got an email.`);
  }
}
