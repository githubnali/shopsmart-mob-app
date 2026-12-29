import { randomUUID } from 'node:crypto';

import { type Card, Gateway, type PageDetails } from './gateway.js';

/**
 * Used until there is an account at a payment company: a page with buttons, and no real money.
 * It forgets everything when the server stops. The real server never uses it, see app.ts.
 */
export class PracticeGateway extends Gateway {
  readonly account = 'PRACTICE';
  private readonly paid = new Map<string, string>();
  private readonly saved = new Map<string, Card[]>();
  readonly refunded: { paymentId: string; reference: string; amount: number }[] = [];
  /** The tests use these to see what happens when the company does not answer. */
  broken = false;

  async createOrder() {
    this.checkBroken();
    return `practice_order_${randomUUID()}`;
  }

  async createCustomer() {
    this.checkBroken();
    return `practice_customer_${randomUUID()}`;
  }

  page({ customerId }: PageDetails) {
    return `<p class="note">This is a practice page. No real money is used.</p>
<form method="post">
  ${customerId ? '<label><input type="checkbox" name="save" value="yes"> Save this practice card (Visa ending in 4242)</label>' : ''}
  <button name="result" value="pay">Pay with the practice card</button>
  <button name="result" value="fail" class="quiet">Let the payment fail</button>
</form>`;
  }

  /** What the buttons on the page do. */
  pay(companyOrderId: string, customerId?: string, save = false) {
    if (!this.paid.has(companyOrderId)) this.paid.set(companyOrderId, `practice_payment_${randomUUID()}`);
    if (save && customerId) {
      this.saved.set(customerId, [{ id: `practice_card_${randomUUID()}`, brand: 'Visa', last4: '4242', expiry: '12/30' }]);
    }
  }

  async findPaid({ companyOrderId }: { companyOrderId: string }) {
    this.checkBroken();
    return this.paid.get(companyOrderId);
  }

  async refund(refund: { paymentId: string; reference: string; amount: number }) {
    this.checkBroken();
    if (!this.refunded.some(({ reference }) => reference === refund.reference)) this.refunded.push(refund);
    return `practice_refund_${refund.reference}`;
  }

  async cards(customerId: string) {
    this.checkBroken();
    return this.saved.get(customerId) ?? [];
  }

  async removeCard(customerId: string, cardId: string) {
    this.checkBroken();
    this.saved.set(customerId, (this.saved.get(customerId) ?? []).filter((card) => card.id !== cardId));
  }

  private checkBroken() {
    if (this.broken) throw new Error('The payment company does not answer');
  }
}
