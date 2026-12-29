import { randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as uuid } from 'uuid';

import { CURRENCY, dollars } from '../cart/bill.js';
import { readCart } from '../cart/cart.service.js';
import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { notify } from '../notifications/notify.js';
import type { StartPayment } from '../orders/order.schema.js';
import { checkCart, OrdersService } from '../orders/orders.service.js';
import { type Card, Gateway, type Person } from './gateway.js';

/** The payment page can be opened for this long. */
const PAGE_MINUTES = 30;
/** How many minutes to wait after each look for a payment that has not come in. After the last one we stop. */
const CHECK_MINUTES = [1, 1, 2, 5, 10, 15, 30, 60, 240, 480, 960, 1440];

type PaymentRow = {
  id: string;
  userId: string | null;
  orderKey: string;
  addressId: string;
  cart: CartLine[];
  amount: number;
  currency: string;
  pageKey: string;
  account: string;
  companyOrderId: string;
  problem: string | null;
  paid: boolean;
  open: boolean;
  orderNumber: string | null;
};
type CartLine = { variantId: string; quantity: number };

const COLUMNS = `p.id, p.user_id AS "userId", p.order_key AS "orderKey", p.address_id AS "addressId", p.cart,
  p.amount_minor AS amount, p.currency, p.page_key AS "pageKey", p.account, p.company_order_id AS "companyOrderId",
  p.problem, p.paid_at IS NOT NULL AS paid, p.created_at > now() - interval '${PAGE_MINUTES} minutes' AS open,
  (SELECT number FROM orders WHERE id = p.order_id) AS "orderNumber"`;

const notAvailable = () =>
  new ApiError(503, 'PAYMENT_NOT_AVAILABLE', 'Paying online does not work right now. Please try again later, or pay in cash when it arrives.');
const notFound = () => new ApiError(404, 'PAYMENT_NOT_FOUND', 'We cannot find this payment.');

/** Paying online: prepare a payment, let the company's page do its work, and place the order once the money is there. */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly orders: OrdersService,
    @Inject(Gateway) private readonly gateway: Gateway | null,
  ) {}

  /** Whether paying online is possible, and the cards someone saved at the payment company. */
  async options(userId: string) {
    let cards: Card[] = [];
    if (this.gateway) {
      const customerId = await this.findCustomer(userId);
      // Without an answer from the company, paying with a new card may still work.
      if (customerId) cards = await this.gateway.cards(customerId).catch(() => []);
    }
    return { online: this.gateway !== null, practice: this.gateway?.account === 'PRACTICE', cards };
  }

  async removeCard(userId: string, cardId: string) {
    const customerId = await this.findCustomer(userId);
    if (this.gateway && customerId) {
      await this.gateway.removeCard(customerId, cardId).catch(() => {
        throw new ApiError(503, 'CARD_NOT_REMOVED', 'We could not remove this card. Please try again later.');
      });
    }
    return this.options(userId);
  }

  /** Step 1: checks the cart like an order, and prepares the payment. The app then opens the page. */
  async start(userId: string, { orderKey, addressId, expectedTotal }: StartPayment) {
    const { gateway } = this;
    if (!gateway) throw notAvailable();

    const ordered = await this.pool.query<{ number: string }>('SELECT number FROM orders WHERE user_id = $1 AND order_key = $2', [userId, orderKey]);
    if (ordered.rows[0]) throw new ApiError(409, 'ALREADY_ORDERED', `You already ordered this. Your order is ${ordered.rows[0].number}.`);
    const cart = await readCart(this.pool, userId);
    checkCart(cart, expectedTotal.amount);
    const address = await this.pool.query('SELECT 1 FROM addresses WHERE id = $1 AND user_id = $2', [addressId, userId]);
    if (!address.rowCount) throw new ApiError(404, 'ADDRESS_NOT_FOUND', 'Please choose a delivery address.');

    const lines = JSON.stringify(cartLines(cart.items));
    const amount = cart.summary.total.amount;
    // Someone who closed the page and tries again pays for the same payment, so it cannot be paid twice.
    const before = await this.pool.query<PaymentRow>(
      `SELECT ${COLUMNS} FROM payments p WHERE user_id = $1 AND order_key = $2 AND address_id = $3 AND amount_minor = $4
         AND cart = $5::jsonb AND account = $6 AND paid_at IS NULL AND created_at > now() - interval '${PAGE_MINUTES - 10} minutes'
       ORDER BY created_at DESC LIMIT 1`,
      [userId, orderKey, addressId, amount, lines, gateway.account],
    );
    if (before.rows[0]) return describe(before.rows[0]);

    const id = uuid();
    await this.ensureCustomer(gateway, userId);
    const companyOrderId = await gateway.createOrder({ reference: id, amount, currency: CURRENCY }).catch((error) => {
      this.logger.warn(`A payment could not be prepared: ${error instanceof Error ? error.message : error}`);
      throw notAvailable();
    });
    await this.pool.query(
      `INSERT INTO payments (id, user_id, order_key, address_id, cart, amount_minor, currency, page_key, account, company_order_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, userId, orderKey, addressId, lines, amount, CURRENCY, randomBytes(32).toString('base64url'), gateway.account, companyOrderId],
    );
    return describe((await this.find('id', id))!);
  }

  /** Step 3: the app asks this while the page is open. */
  async status(userId: string, id: string) {
    const payment = await this.find('id', id);
    if (payment?.userId !== userId) throw notFound();
    return describe(await this.settle(payment));
  }

  /** Step 2: what the payment page shows. */
  async page(pageKey: string, nonce: string) {
    const payment = await this.find('page_key', pageKey);
    if (!payment) return undefined;
    const usable = this.gateway && payment.account === this.gateway.account && payment.open && !payment.paid && payment.userId;
    return {
      amount: dollars(payment.amount),
      paid: payment.paid,
      problem: payment.problem,
      form: usable
        ? this.gateway!.page({
            companyOrderId: payment.companyOrderId,
            amount: payment.amount,
            currency: payment.currency,
            customerId: await this.findCustomer(payment.userId!),
            person: await this.person(payment.userId!),
            nonce,
          })
        : undefined,
    };
  }

  /** The payment behind a page, for the practice buttons. */
  async forPractice(pageKey: string) {
    const payment = await this.find('page_key', pageKey);
    if (!payment?.open || payment.paid || !payment.userId) return undefined;
    return { companyOrderId: payment.companyOrderId, customerId: await this.findCustomer(payment.userId) };
  }

  async checkPage(pageKey: string) {
    const payment = await this.find('page_key', pageKey);
    if (!payment) throw notFound();
    return { done: (await this.settle(payment)).paid };
  }

  /** For the worker: payments where the page was closed before we heard about the money. */
  async checkWaiting() {
    for (;;) {
      const { rows } = await this.pool.query<{ id: string }>(
        `UPDATE payments SET checks = checks + 1,
                next_check_at = CASE WHEN checks < $2 THEN now() + make_interval(mins => ($1::int[])[checks + 1]) END
         WHERE id = (SELECT id FROM payments WHERE next_check_at <= now() AND account = $3
                     ORDER BY next_check_at LIMIT 1 FOR UPDATE SKIP LOCKED)
         RETURNING id`,
        [CHECK_MINUTES, CHECK_MINUTES.length, this.gateway?.account ?? ''],
      );
      if (!rows[0]) return;
      await this.settle((await this.find('id', rows[0].id))!);
    }
  }

  /** Asks the company whether it was paid, and if so places the order, or gives the money back when that is not possible. */
  private async settle(payment: PaymentRow): Promise<PaymentRow> {
    if (payment.paid || !this.gateway || payment.account !== this.gateway.account) return payment;
    let companyPaymentId: string | undefined;
    try {
      companyPaymentId = await this.gateway.findPaid(payment);
    } catch (error) {
      this.logger.warn(`Payment ${payment.id} could not be checked: ${error instanceof Error ? error.message : error}`);
      return payment; // we look again later
    }
    if (!companyPaymentId) return payment;

    await transaction(this.pool, async (db) => {
      // The person first, as everywhere else. Then the payment, so that it is handled once.
      await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [payment.userId]);
      const { rows } = await db.query<{ paid: boolean; userId: string | null }>(
        'SELECT paid_at IS NOT NULL AS paid, user_id AS "userId" FROM payments WHERE id = $1 FOR UPDATE',
        [payment.id],
      );
      if (!rows[0] || rows[0].paid) return;
      await db.query('UPDATE payments SET paid_at = now(), company_payment_id = $2, next_check_at = NULL WHERE id = $1', [
        payment.id,
        companyPaymentId,
      ]);

      await db.query('SAVEPOINT before_order');
      try {
        const orderId = await this.order(db, rows[0].userId, payment);
        await db.query('UPDATE payments SET order_id = $2 WHERE id = $1', [payment.id, orderId]);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error; // undoes everything, so we try it again later
        await db.query('ROLLBACK TO SAVEPOINT before_order');
        const problem = `${error.message} We are giving you your ${dollars(payment.amount)} back.`;
        await db.query('UPDATE payments SET problem = $2 WHERE id = $1', [payment.id, problem]);
        await db.query(`INSERT INTO refunds (id, payment_id, reason, amount_minor) VALUES ($1, $2, 'NO_ORDER', $3)`, [
          uuid(),
          payment.id,
          payment.amount,
        ]);
        if (rows[0].userId) await notify(db, rows[0].userId, { category: 'SHIPMENTS', title: 'Your order was not placed', text: problem });
      }
    });
    return (await this.find('id', payment.id))!;
  }

  private async order(db: PoolClient, userId: string | null, { orderKey, addressId, cart, amount, currency }: PaymentRow) {
    if (!userId) throw new ApiError(409, 'ACCOUNT_DELETED', 'Your account was deleted.');
    const now = await readCart(db, userId);
    const before = await db.query('SELECT 1 FROM orders WHERE user_id = $1 AND order_key = $2', [userId, orderKey]);
    if (before.rowCount) throw new ApiError(409, 'ALREADY_ORDERED', 'You already ordered this.');
    if (JSON.stringify(cartLines(now.items)) !== JSON.stringify(cartLines(cart))) {
      throw new ApiError(409, 'CART_CHANGED', 'Your cart was changed while you were paying.');
    }
    return this.orders.placeIn(db, userId, { orderKey, addressId, expectedTotal: { amount, currency: currency as typeof CURRENCY } }, 'ONLINE');
  }

  private async find(by: 'id' | 'page_key', value: string): Promise<PaymentRow | undefined> {
    const { rows } = await this.pool.query<PaymentRow>(`SELECT ${COLUMNS} FROM payments p WHERE p.${by} = $1`, [value]);
    return rows[0];
  }

  private async findCustomer(userId: string): Promise<string | undefined> {
    const { rows } = await this.pool.query<{ customer_id: string }>(
      'SELECT customer_id FROM payment_customers WHERE user_id = $1 AND account = $2',
      [userId, this.gateway?.account ?? ''],
    );
    return rows[0]?.customer_id;
  }

  /** Without a customer, paying works too. Only saving a card does not. */
  private async ensureCustomer(gateway: Gateway, userId: string) {
    if (await this.findCustomer(userId)) return;
    try {
      const customerId = await gateway.createCustomer(await this.person(userId));
      await this.pool.query('INSERT INTO payment_customers (user_id, account, customer_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
        userId,
        gateway.account,
        customerId,
      ]);
    } catch (error) {
      this.logger.warn(`No customer was made at the payment company: ${error instanceof Error ? error.message : error}`);
    }
  }

  private async person(userId: string): Promise<Person> {
    const { rows } = await this.pool.query<Person>('SELECT full_name AS name, email, phone FROM users WHERE id = $1', [userId]);
    return rows[0]!;
  }
}

/** Only what matters, always in the same order, to compare two carts. */
const cartLines = (items: CartLine[]): CartLine[] =>
  items
    .map(({ variantId, quantity }) => ({ variantId, quantity }))
    .sort((a, b) => (a.variantId < b.variantId ? -1 : 1));

/** What the app gets. `page` goes after the server's address, like a photo. */
function describe({ id, pageKey, paid, open, problem, orderNumber }: PaymentRow) {
  return {
    id,
    page: `/pay/${pageKey}`,
    status: problem ? 'NO_ORDER' : paid ? 'ORDERED' : open ? 'WAITING' : 'EXPIRED',
    orderNumber,
    problem,
  };
}
