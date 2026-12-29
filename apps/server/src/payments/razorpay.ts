import { Logger } from '@nestjs/common';

import { type Card, escapeHtml, Gateway, type PageDetails, type Person } from './gateway.js';

export type RazorpayKeys = { id: string; secret: string; /** Only the tests use another address. */ address?: string };

type Payment = { id: string; status: string; amount: number; currency: string };
type Token = { id: string; method: string; card?: { last4: string | number; network: string; expiry_month: number; expiry_year: number } };

const TIMEOUT = 10_000;

/** Razorpay (razorpay.com). Its own window asks for the card, UPI or bank, so card numbers never reach our server. */
export class Razorpay extends Gateway {
  private readonly logger = new Logger('Razorpay');
  readonly account: string;

  constructor(private readonly keys: RazorpayKeys) {
    super();
    this.account = keys.id;
  }

  async createOrder({ reference, amount, currency }: { reference: string; amount: number; currency: string }) {
    return (await this.call<{ id: string }>('POST', '/orders', { amount, currency, receipt: reference })).id;
  }

  async createCustomer({ name, email, phone }: Person) {
    // Razorpay allows only these characters in a name. "0" means: when they are there already, give me that one.
    const allowed = name.replace(/[^A-Za-z0-9 .'/@&_()-]/g, '').replace(/^[^A-Za-z0-9]+/, '').trim();
    return (
      await this.call<{ id: string }>('POST', '/customers', {
        name: allowed.length >= 3 ? allowed : 'Customer',
        email,
        ...(phone && { contact: phone }),
        fail_existing: '0',
      })
    ).id;
  }

  async findPaid({ companyOrderId, amount, currency }: { companyOrderId: string; amount: number; currency: string }) {
    const { items } = await this.call<{ items: Payment[] }>('GET', `/orders/${encodeURIComponent(companyOrderId)}/payments`);
    const right = items.filter((payment) => payment.amount === amount && payment.currency === currency);
    const captured = right.find((payment) => payment.status === 'captured');
    if (captured) return captured.id;
    // The bank has kept the money apart for us. Most accounts take it by themselves. This is for those that do not.
    const waiting = right.find((payment) => payment.status === 'authorized');
    if (!waiting) return undefined;
    await this.call('POST', `/payments/${encodeURIComponent(waiting.id)}/capture`, { amount, currency });
    return waiting.id;
  }

  async refund({ paymentId, reference, amount }: { paymentId: string; reference: string; amount: number }) {
    const { id } = await this.call<{ id: string }>(
      'POST',
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      { amount, receipt: reference },
      { 'X-Refund-Idempotency': reference },
    );
    return id;
  }

  async cards(customerId: string): Promise<Card[]> {
    const { items } = await this.call<{ items: Token[] }>('GET', `/customers/${encodeURIComponent(customerId)}/tokens`);
    return items.flatMap(({ id, method, card }) =>
      method === 'card' && card
        ? [{
            id,
            brand: card.network,
            last4: String(card.last4).padStart(4, '0'),
            expiry: `${String(card.expiry_month).padStart(2, '0')}/${String(card.expiry_year).slice(-2)}`,
          }]
        : [],
    );
  }

  async removeCard(customerId: string, cardId: string) {
    await this.call('DELETE', `/customers/${encodeURIComponent(customerId)}/tokens/${encodeURIComponent(cardId)}`);
  }

  page({ companyOrderId, amount, currency, customerId, person, nonce }: PageDetails) {
    const options = {
      key: this.keys.id,
      order_id: companyOrderId,
      amount,
      currency,
      name: 'Shopsmart',
      prefill: { name: person.name, email: person.email, contact: person.phone ?? undefined },
      theme: { color: '#4B6570' },
      ...(customerId && { customer_id: customerId, remember_customer: true }),
    };
    // "<" could end the script too early, e.g. in someone's name.
    const json = JSON.stringify(options).replace(/</g, '\\u003c');
    return `<button id="pay" type="button">Pay now</button>
<p id="status" role="status"></p>
<script src="https://checkout.razorpay.com/v1/checkout.js" nonce="${escapeHtml(nonce)}"></script>
<script nonce="${escapeHtml(nonce)}">
  const status = document.getElementById('status');
  const button = document.getElementById('pay');
  // Our server asks Razorpay itself whether it was paid. What this page says does not count.
  async function check() {
    button.hidden = true;
    status.textContent = 'Checking your payment…';
    for (let attempt = 0; attempt < 10; attempt++) {
      const answer = await fetch(location.pathname + '/check', { method: 'POST' }).then((r) => r.json()).catch(() => ({}));
      if (answer.done) return location.reload();
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    status.textContent = 'This takes a little longer. Go back to the app: your order appears there once the payment has arrived.';
  }
  button.addEventListener('click', () => {
    if (!window.Razorpay) return (status.textContent = 'The payment window did not open. Check your internet connection and load this page again.');
    const checkout = new Razorpay({ ...${json}, handler: check, modal: { ondismiss: () => (status.textContent = 'You did not pay. Tap "Pay now" to try again.') } });
    checkout.on('payment.failed', () => (status.textContent = 'This payment did not work. Try again, or choose another way to pay.'));
    checkout.open();
  });
</script>`;
  }

  private async call<T>(method: string, path: string, body?: object, headers: Record<string, string> = {}): Promise<T> {
    const response = await fetch((this.keys.address ?? 'https://api.razorpay.com/v1') + path, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.keys.id}:${this.keys.secret}`).toString('base64')}`,
        ...(body && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const answer = await response.json().catch(() => undefined);
    if (response.ok) return answer as T;
    const reason = answer?.error?.description ?? `status ${response.status}`;
    this.logger.warn(`${method} ${path.split('/')[1]} was refused: ${reason}`);
    throw new Error(`Razorpay: ${reason}`);
  }
}
