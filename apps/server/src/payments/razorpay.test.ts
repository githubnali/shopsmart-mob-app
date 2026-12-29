import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';

import { Razorpay } from './razorpay.js';

/** Stands in for Razorpay's own server: remembers what we ask, and answers with `answers`. */
type Asked = { method: string; url: string; body: any; headers: Record<string, unknown> };
const asked: Asked[] = [];
let answers: Record<string, unknown> = {};
const server = createServer(async (request, response) => {
  let text = '';
  for await (const part of request) text += part;
  const name = `${request.method} ${request.url}`;
  asked.push({ method: request.method!, url: request.url!, body: text && JSON.parse(text), headers: request.headers });
  response.writeHead(name in answers ? 200 : 400, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(answers[name] ?? { error: { description: 'Not allowed' } }));
});
let razorpay: Razorpay;

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  razorpay = new Razorpay({ id: 'key', secret: 'secret', address: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
});
after(() => server.close());
beforeEach(() => {
  asked.length = 0;
  answers = {};
});

const person = { name: 'Kyle </script> Garrick', email: 'kyle@email.com', phone: null };
const order = { companyOrderId: 'order_1', amount: 1700, currency: 'USD' };

test('prepares a payment with our keys', async () => {
  answers = { 'POST /orders': { id: 'order_1' } };
  assert.equal(await razorpay.createOrder({ reference: 'abc', amount: 1700, currency: 'USD' }), 'order_1');
  assert.deepEqual(asked[0]!.body, { amount: 1700, currency: 'USD', receipt: 'abc' });
  assert.equal(asked[0]!.headers.authorization, `Basic ${Buffer.from('key:secret').toString('base64')}`);
});

test('only counts money that is really there', async () => {
  const path = 'GET /orders/order_1/payments';
  const payment = { id: 'pay_1', amount: 1700, currency: 'USD' };
  for (const wrong of [{ status: 'failed' }, { status: 'created' }, { status: 'captured', amount: 100 }, { status: 'captured', currency: 'INR' }]) {
    answers = { [path]: { items: [{ ...payment, ...wrong }] } };
    assert.equal(await razorpay.findPaid(order), undefined);
  }
  answers = { [path]: { items: [{ ...payment, id: 'pay_0', status: 'failed' }, { ...payment, status: 'captured' }] } };
  assert.equal(await razorpay.findPaid(order), 'pay_1');

  answers = { [path]: { items: [{ ...payment, status: 'authorized' }] }, 'POST /payments/pay_1/capture': {} };
  assert.equal(await razorpay.findPaid(order), 'pay_1');
  assert.deepEqual(asked.at(-1)!.body, { amount: 1700, currency: 'USD' });
});

test('refunds with a key that stops doubles', async () => {
  answers = { 'POST /payments/pay_1/refund': { id: 'rfnd_1' } };
  assert.equal(await razorpay.refund({ paymentId: 'pay_1', reference: '0199-abc-def', amount: 500 }), 'rfnd_1');
  assert.equal(asked[0]!.headers['x-refund-idempotency'], '0199-abc-def');
  await assert.rejects(razorpay.refund({ paymentId: 'pay_2', reference: '0199-abc-def', amount: 500 }), /Not allowed/);
});

test('makes a customer with a name that is allowed, and reads the saved cards', async () => {
  answers = {
    'POST /customers': { id: 'cust_1' },
    'GET /customers/cust_1/tokens': {
      items: [
        { id: 'token_1', method: 'card', card: { last4: 42, network: 'Visa', expiry_month: 2, expiry_year: 2029 } },
        { id: 'token_2', method: 'upi' },
      ],
    },
  };
  assert.equal(await razorpay.createCustomer({ ...person, name: '李' }), 'cust_1');
  assert.equal(asked[0]!.body.name, 'Customer');
  assert.deepEqual(await razorpay.cards('cust_1'), [{ id: 'token_1', brand: 'Visa', last4: '0042', expiry: '02/29' }]);
});

test('a name cannot break out of the page', () => {
  const html = razorpay.page({ ...order, customerId: undefined, person, nonce: 'abc' });
  assert.equal(html.match(/<\/script>/g)!.length, 2);
  assert.ok(!html.includes('secret'));
});
