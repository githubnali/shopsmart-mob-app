import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { readConfig } from '../config.js';
import { startTestServer } from '../testing/test-server.js';
import { moveOrder } from './shop.js';

const PASSWORD = 'S3cure!pass';
const KYLE = 'kyle@email.com';
const SHOP = 'shop@email.com';
const SHIRT = 'SKELETON-PRINT-T-SHIRT-M'; // $17
const TEE = 'FASHION-STYLE-PLAIN-T-SHIRT-M'; // $24

type Person = { token: string; addressId: string };
let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
let kyle: Person;
const ids: Record<string, string> = {};

before(async () => {
  server = await startTestServer('order_emails');
  pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  for (const { id, sku } of (await server.db.query('SELECT id, sku FROM product_variants')).rows) ids[sku] = id;
  kyle = await register(KYLE);
});
after(async () => {
  await pool?.end();
  await server?.stop();
});
beforeEach(async () => {
  await server.db.query('DELETE FROM orders');
  server.mailer.broken = false;
  server.mailer.sent.length = 0;
});

async function register(email: string): Promise<Person> {
  const details = { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true };
  const { body } = await server.post('/auth/signup', details);
  const verified = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  const token = verified.body.accessToken;
  const address = {
    label: 'Home', recipient: 'Asha Rao', phone: '+919876543210', street: '1 Main Road',
    city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India',
  };
  return { token, addressId: (await server.post('/addresses', address, token)).body.items[0].id };
}

/** Orders two shirts and a tee: 34 + 24 + 15 shipping - 5 offer + 4.64 tax. */
async function order({ token, addressId } = kyle, changes: object = {}) {
  await server.post('/cart/items', { variantId: ids[SHIRT], quantity: 2 }, token);
  await server.post('/cart/items', { variantId: ids[TEE], quantity: 1 }, token);
  const { summary } = (await server.get('/cart', token)).body;
  const request = { orderKey: randomUUID(), addressId, paymentMethod: 'COD', expectedTotal: summary.total, ...changes };
  const { status, body } = await server.post('/orders', request, token);
  return { status, request, ...body.items?.[0] };
}
const cancel = (itemId: string) => server.post(`/orders/items/${itemId}/cancel`, { reason: 'MISTAKE' }, kyle.token);
const waiting = async () =>
  (await server.db.query('SELECT attempts FROM order_emails WHERE next_try_at IS NOT NULL ORDER BY id')).rows;
/** Pretends that the waiting time after a failed try is over. */
const hurry = () => server.db.query('UPDATE order_emails SET next_try_at = now() WHERE next_try_at IS NOT NULL');
const subjects = (to: string) => server.mails(to).map((mail) => mail.subject);

test('a new order: the customer gets the bill, the shop hears what to pack', async () => {
  const { number, arrivesAt } = await order();
  assert.equal(server.mailer.sent.length, 0); // ordering never waits for an email
  await server.sendOrderEmails();

  const [mine, ...more] = server.mails(KYLE);
  assert.deepEqual(more, []);
  assert.equal(mine?.subject, `We got your order ${number}`);
  const day = new Date(arrivesAt).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Asia/Kolkata' });
  assert.equal(
    mine?.text,
    `Hi Kyle Garrick,

Thank you for shopping with us. This is your order ${number}:

2 x Skeleton print T-shirt, size M: $34
1 x Fashion style plain T-shirt, size M: $24

Items: $58
Shipping: $15
Offer: -$5
Tax: $4.64
To pay in cash when it arrives: $72.64

It goes to:
Asha Rao
1 Main Road, Pune, Maharashtra, 411001, India
+919876543210

We expect it to arrive on ${day}. Until it leaves, you can cancel it in the app, under Orders.

Shopsmart`,
  );

  const [forShop, ...others] = server.mails(SHOP);
  assert.deepEqual(others, []);
  assert.equal(forShop?.subject, `New order ${number}: collect $72.64`);
  for (const part of ['2 x SKELETON-PRINT-T-SHIRT-M', '1 x FASHION-STYLE-PLAIN-T-SHIRT-M', '1 Main Road, Pune', '+919876543210', `${number} ready`]) {
    assert.ok(forShop?.text.includes(part), part);
  }

  await server.sendOrderEmails(); // nothing is sent twice
  assert.equal(server.mailer.sent.length, 2);
});

test('a second try of the same order, or a refused one, gives no emails', async () => {
  const { request } = await order();
  await server.post('/orders', request, kyle.token);
  assert.equal((await waiting()).length, 2);
  await server.db.query('DELETE FROM orders');
  assert.equal((await order(kyle, { expectedTotal: { amount: 1, currency: 'USD' } })).status, 422);
  assert.equal((await waiting()).length, 0);
  await server.db.query('DELETE FROM carts');
});

test('the customer hears about each step, the shop does not', async () => {
  const { number } = await order();
  for (const step of ['ready', 'out', 'delivered']) {
    await moveOrder(pool, number, step);
    await server.sendOrderEmails();
  }
  assert.deepEqual(subjects(KYLE), [
    `We got your order ${number}`,
    `Your order ${number} is packed`,
    `Your order ${number} is on its way`,
    `Your order ${number} was delivered`,
  ]);
  assert.match(server.mails(KYLE)[2]?.text ?? '', /have \$72\.64 in cash ready/);
  assert.equal(server.mails(SHOP).length, 1);
});

test('steps that are already over are left out', async () => {
  const { number } = await order();
  for (const step of ['ready', 'out', 'delivered']) await moveOrder(pool, number, step);
  await server.sendOrderEmails();
  assert.deepEqual(subjects(KYLE), [`We got your order ${number}`, `Your order ${number} was delivered`]);
  assert.equal((await waiting()).length, 0);
});

test('cancelling: both hear it once, with what is left to pay', async () => {
  const { number, items } = await order();
  await server.sendOrderEmails();
  server.mailer.sent.length = 0;

  await Promise.all([cancel(items[0].id), cancel(items[0].id)]);
  await server.sendOrderEmails();
  assert.deepEqual(subjects(KYLE), ['Cancelled: Skeleton print T-shirt']);
  assert.match(server.mails(KYLE)[0]?.text ?? '', /You now pay \$38\.85 in cash/);
  assert.deepEqual(subjects(SHOP), [`Cancelled: ${SHIRT} in order ${number}`]);
  assert.match(server.mails(SHOP)[0]?.text ?? '', /Still to pack:\n1 x FASHION[^]*Collect \$38\.85/);

  await cancel(items[1].id);
  await server.sendOrderEmails();
  assert.match(server.mails(KYLE)[1]?.text ?? '', /do not have to pay anything/);
  assert.match(server.mails(SHOP)[1]?.text ?? '', /Do not send it/);
});

test('when the email company is down, ordering still works and the emails come later', async () => {
  server.mailer.broken = true;
  assert.equal((await order()).status, 201);
  await server.sendOrderEmails();
  assert.deepEqual(await waiting(), [{ attempts: 1 }, { attempts: 0 }]); // stops at the first failure

  server.mailer.broken = false;
  await server.sendOrderEmails();
  assert.deepEqual([server.mails(KYLE).length, server.mails(SHOP).length], [0, 1]); // the first one has to wait
  await hurry();
  await server.sendOrderEmails();
  assert.deepEqual([server.mails(KYLE).length, server.mails(SHOP).length], [1, 1]);
});

test('gives up after seven tries', async () => {
  await order();
  await server.db.query(`DELETE FROM order_emails WHERE recipient = 'SHOP'`);
  server.mailer.broken = true;
  for (let attempt = 1; attempt <= 7; attempt++) {
    assert.deepEqual(await waiting(), [{ attempts: attempt - 1 }]);
    await server.sendOrderEmails();
    await hurry();
  }
  assert.deepEqual(await waiting(), []);
  const { rows } = await server.db.query('SELECT sent_at FROM order_emails');
  assert.deepEqual(rows, [{ sent_at: null }]);
});

test('two servers at once never send the same email', async () => {
  for (let count = 0; count < 5; count++) await order();
  await Promise.all(Array.from({ length: 4 }, () => server.sendOrderEmails()));
  assert.deepEqual([server.mails(KYLE).length, server.mails(SHOP).length], [5, 5]);
});

test('someone who deleted their account gets no more order emails', async () => {
  const leaver = await register('leaver@email.com');
  const { number } = await order(leaver);
  await server.post('/me', { password: PASSWORD }, leaver.token, 'DELETE');
  server.mailer.sent.length = 0;
  await moveOrder(pool, number, 'ready');
  await server.sendOrderEmails();
  assert.deepEqual(subjects('leaver@email.com'), []);
  assert.equal(server.mails(SHOP).length, 1); // the parcel still has to go out
  assert.deepEqual(await waiting(), []);
});

test('the shop address is the sending address, unless SHOP_EMAIL says otherwise', () => {
  const env = { ...process.env, SMTP_HOST: 'x.example', SMTP_USER: 'me@x.example', SMTP_PASSWORD: 'x', MAIL_FROM: '' };
  assert.equal(readConfig({ ...env, SHOP_EMAIL: '' }).shopEmail, 'me@x.example');
  assert.equal(readConfig({ ...env, SHOP_EMAIL: 'boss@x.example' }).shopEmail, 'boss@x.example');
  assert.throws(() => readConfig({ ...env, SHOP_EMAIL: 'a@x.example,b@x.example' }), /SHOP_EMAIL/);
});
