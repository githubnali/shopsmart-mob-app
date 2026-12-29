import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { moveRequest } from '../orders/returns-shop.js';
import { moveOrder } from '../orders/shop.js';
import { startTestServer } from '../testing/test-server.js';

const KYLE = 'kyle@email.com';
const SHIRT_M = 'SKELETON-PRINT-T-SHIRT-M'; // $17
const TEE_M = 'FASHION-STYLE-PLAIN-T-SHIRT-M'; // $24

type Person = { token: string; addressId: string };
let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
let kyle: Person;
let other: Person;
const ids: Record<string, string> = {};

before(async () => {
  server = await startTestServer('payments');
  pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  for (const { id, sku } of (await server.db.query('SELECT id, sku FROM product_variants')).rows) ids[sku] = id;
  kyle = await register(KYLE);
  other = await register('other@email.com');
});
after(async () => {
  await pool?.end();
  await server?.stop();
});
beforeEach(async () => {
  server.gateway.broken = false;
  server.gateway.refunded.length = 0;
  await server.db.query('DELETE FROM refunds');
  await server.db.query('DELETE FROM payments');
  await server.db.query('DELETE FROM orders');
  await server.db.query('DELETE FROM carts');
  await server.db.query('DELETE FROM notifications');
  await server.db.query('UPDATE product_variants SET stock_qty = 20');
  server.mailer.sent.length = 0;
});

async function register(email: string): Promise<Person> {
  const details = { fullName: 'Kyle Garrick', email, password: 'S3cure!pass', termsAccepted: true };
  const { body } = await server.post('/auth/signup', details);
  const verified = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  const token = verified.body.accessToken;
  const address = {
    label: 'Home', recipient: 'Kyle Garrick', phone: '+919876543210', street: '1 Main Road',
    city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India',
  };
  return { token, addressId: (await server.post('/addresses', address, token)).body.items[0].id };
}

const add = (sku: string, quantity = 1) => server.post('/cart/items', { variantId: ids[sku], quantity }, kyle.token);
const cart = async () => (await server.get('/cart', kyle.token)).body;
const orders = async () => (await server.get('/orders', kyle.token)).body.items;
const status = async (id: string, person = kyle) => (await server.get(`/payments/${id}`, person.token)).body;

async function start(changes: object = {}) {
  const { summary } = await cart();
  return server.post('/payments', { orderKey: randomUUID(), addressId: kyle.addressId, expectedTotal: summary.total, ...changes }, kyle.token);
}
/** Presses a button on the page, like a browser. */
async function press(page: string, fields: Record<string, string>) {
  const response = await fetch(server.address + page, { method: 'POST', body: new URLSearchParams(fields) });
  return { status: response.status, html: await response.text() };
}
const pay = (page: string) => press(page, { result: 'pay' });

test('needs a login, except the page itself', async () => {
  assert.equal((await server.get('/payments')).status, 401);
  assert.equal((await server.post('/payments', {})).status, 401);
  assert.equal((await server.get(`/payments/${randomUUID()}`)).status, 401);
  assert.equal((await fetch(`${server.address}/pay/${'a'.repeat(43)}`)).status, 404);
  assert.equal((await fetch(`${server.address}/pay/short`)).status, 400);
});

test('places the order only once the money is there', async () => {
  await add(TEE_M, 2);
  const { summary } = await cart();
  const started = await start();
  assert.equal(started.status, 201);
  const { id, page } = started.body;
  assert.equal(started.body.status, 'WAITING');
  assert.deepEqual(await orders(), []);

  const shown = await fetch(server.address + page);
  assert.match(shown.headers.get('content-security-policy')!, /frame-ancestors 'none'/);
  assert.ok((await shown.text()).includes(`$${summary.total.amount / 100}`));
  assert.match((await press(page, { result: 'fail' })).html, /did not work/);
  assert.equal((await status(id)).status, 'WAITING');

  assert.match((await pay(page)).html, /Thank you/);
  const [order] = await orders();
  assert.equal(order.paymentMethod, 'ONLINE');
  assert.deepEqual(order.summary, summary);
  const now = await status(id);
  assert.deepEqual([now.status, now.orderNumber], ['ORDERED', order.number]);
  assert.deepEqual((await cart()).items, []);

  await pay(page); // the page was loaded again
  assert.equal((await orders()).length, 1);
  await server.runPayments();
  assert.deepEqual(server.gateway.refunded, []);
});

test('checking at the same moment places one order', async () => {
  await add(SHIRT_M);
  const { id } = (await start()).body;
  const { rows } = await server.db.query('SELECT company_order_id FROM payments WHERE id = $1', [id]);
  server.gateway.pay(rows[0].company_order_id);
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => status(id)));
  assert.ok(answers.every((answer) => answer.status === 'ORDERED'));
  assert.equal((await orders()).length, 1);
});

test('nobody else sees the payment, and trying again uses the same one', async () => {
  await add(SHIRT_M);
  const orderKey = randomUUID();
  const first = (await start({ orderKey })).body;
  assert.equal((await server.get(`/payments/${first.id}`, other.token)).status, 404);
  assert.equal((await start({ orderKey })).body.id, first.id);
  await add(SHIRT_M);
  assert.notEqual((await start({ orderKey })).body.id, first.id);
});

test('refuses what an order would refuse', async () => {
  assert.equal((await start()).body.error.code, 'CART_EMPTY');
  await add(SHIRT_M);
  assert.equal((await start({ expectedTotal: { amount: 1, currency: 'USD' } })).body.error.code, 'PRICE_CHANGED');
  assert.equal((await start({ addressId: other.addressId })).status, 404);
  server.gateway.broken = true;
  assert.equal((await start()).body.error.code, 'PAYMENT_NOT_AVAILABLE');
  assert.equal((await server.db.query('SELECT 1 FROM payments')).rowCount, 0);
});

test('gives the money back when the cart changed or was ordered in the meantime', async () => {
  await add(SHIRT_M);
  const { total } = (await cart()).summary;
  const { id, page } = (await start()).body;
  await add(TEE_M);
  assert.match((await pay(page)).html, /not placed/);
  const now = await status(id);
  assert.equal(now.status, 'NO_ORDER');
  assert.match(now.problem, /cart was changed.*back/);
  assert.deepEqual(await orders(), []);
  await server.runPayments();
  await server.runPayments();
  assert.deepEqual(server.gateway.refunded.map(({ amount }) => amount), [total.amount]);
  const { items } = (await server.get('/notifications', kyle.token)).body;
  assert.ok(items.some((item: { title: string }) => item.title === 'Your order was not placed'));

  const orderKey = randomUUID();
  const { summary } = await cart();
  const second = (await start({ orderKey })).body;
  const cash = { orderKey, addressId: kyle.addressId, paymentMethod: 'COD', expectedTotal: summary.total };
  assert.equal((await server.post('/orders', cash, kyle.token)).status, 201);
  await pay(second.page);
  assert.equal((await status(second.id)).status, 'NO_ORDER');
  assert.equal((await orders()).length, 1);
});

test('gives the money back when it sold out while paying', async () => {
  await add(SHIRT_M);
  const { id, page } = (await start()).body;
  await server.db.query('UPDATE product_variants SET stock_qty = 0');
  await pay(page);
  assert.equal((await status(id)).status, 'NO_ORDER');
  await server.runPayments();
  assert.equal(server.gateway.refunded.length, 1);
});

test('finds a payment later when nobody came back to the app', async () => {
  await add(SHIRT_M);
  const { id } = (await start()).body;
  const { rows } = await server.db.query('SELECT company_order_id FROM payments WHERE id = $1', [id]);
  server.gateway.pay(rows[0].company_order_id);
  await server.runPayments();
  assert.equal((await orders()).length, 0); // not yet its turn
  await server.db.query('UPDATE payments SET next_check_at = now()');
  await server.runPayments();
  assert.equal((await orders()).length, 1);
  assert.equal((await status(id)).status, 'ORDERED');
});

test('stops looking after a while', async () => {
  await add(SHIRT_M);
  await start();
  for (let i = 0; i < 13; i++) {
    await server.db.query('UPDATE payments SET next_check_at = now() WHERE next_check_at IS NOT NULL');
    await server.runPayments();
  }
  assert.equal((await server.db.query('SELECT next_check_at FROM payments')).rows[0].next_check_at, null);
});

test('an old page can no longer be used', async () => {
  await add(SHIRT_M);
  const { id, page } = (await start()).body;
  await server.db.query(`UPDATE payments SET created_at = now() - interval '31 minutes'`);
  assert.match((await pay(page)).html, /expired/);
  assert.equal((await status(id)).status, 'EXPIRED');
});

test('cancelling gives back exactly what was paid', async () => {
  await add(SHIRT_M);
  await add(TEE_M, 2);
  const { total } = (await cart()).summary;
  await pay((await start()).body.page);
  const [order] = await orders();
  for (const item of order.items) {
    assert.equal((await server.post(`/orders/items/${item.id}/cancel`, { reason: 'MISTAKE' }, kyle.token)).status, 200);
  }
  await server.runPayments();
  assert.equal(server.gateway.refunded.length, 2);
  assert.equal(server.gateway.refunded.reduce((sum, { amount }) => sum + amount, 0), total.amount);

  await server.sendOrderEmails();
  const mails = server.mails(KYLE).map(({ text }) => text).join('\n');
  assert.match(mails, /the same way you paid/);
  assert.doesNotMatch(mails, /in cash/);
  assert.doesNotMatch(server.mails('shop@email.com').map(({ text }) => text).join('\n'), /Collect \$/);
});

test('a return gives the money back online, once', async () => {
  await add(SHIRT_M);
  await pay((await start()).body.page);
  const [{ number, items }] = await orders();
  for (const step of ['ready', 'out', 'delivered']) await moveOrder(pool, number, step);
  await server.post(`/orders/items/${items[0].id}/return`, { reason: 'FAULTY' }, kyle.token);
  const { rows } = await server.db.query('SELECT number FROM return_requests');
  for (const step of ['pickup', 'received']) await moveRequest(pool, rows[0].number, step);
  await server.runPayments();
  assert.equal(server.gateway.refunded.length, 0);
  assert.match(await moveRequest(pool, rows[0].number, 'refunded'), /back online/);
  await server.runPayments();
  await server.runPayments();
  assert.deepEqual(server.gateway.refunded.map(({ amount }) => amount), [items[0].refund.amount]);

  await server.sendOrderEmails();
  assert.doesNotMatch(server.mails(KYLE).map(({ text }) => text).join('\n'), /in cash/);
});

test('a refund is tried again, and in the end the shop is asked to do it', async () => {
  await add(SHIRT_M);
  await pay((await start()).body.page);
  const [{ items }] = await orders();
  await server.post(`/orders/items/${items[0].id}/cancel`, { reason: 'MISTAKE' }, kyle.token);
  server.gateway.broken = true;
  for (let i = 0; i < 7; i++) {
    await server.db.query('UPDATE refunds SET next_try_at = now()');
    await server.runPayments();
  }
  assert.equal(server.mails('shop@email.com').filter(({ subject }) => /back yourself/.test(subject)).length, 1);
  const { rows } = await server.db.query('SELECT next_try_at, done_at FROM refunds');
  assert.deepEqual(rows, [{ next_try_at: null, done_at: null }]);
});

test('saves a card at the payment company, and removes it', async () => {
  await add(SHIRT_M);
  const { page } = (await start()).body;
  await press(page, { result: 'pay', save: 'yes' });
  const { body } = await server.get('/payments', kyle.token);
  assert.equal(body.online, true);
  assert.equal(body.cards[0].last4, '4242');
  assert.deepEqual((await server.get('/payments', other.token)).body.cards, []);
  await server.post(`/payments/cards/${body.cards[0].id}`, undefined, other.token, 'DELETE');
  assert.equal((await server.get('/payments', kyle.token)).body.cards.length, 1);
  const removed = await server.post(`/payments/cards/${body.cards[0].id}`, undefined, kyle.token, 'DELETE');
  assert.deepEqual(removed.body.cards, []);
});
