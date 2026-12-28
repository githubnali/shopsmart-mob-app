import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';
import { moveRequest, openRequests, rejectRequest } from './returns-shop.js';
import { moveOrder } from './shop.js';

const PASSWORD = 'S3cure!pass';
const KYLE = 'kyle@email.com';
const SHOP = 'shop@email.com';
const SHIRT_M = 'SKELETON-PRINT-T-SHIRT-M'; // $17
const SHIRT_L = 'SKELETON-PRINT-T-SHIRT-L';
const TEE_L = 'FASHION-STYLE-PLAIN-T-SHIRT-L';
const BAG = 'QUILTED-SHOULDER-BAG';

type Person = { token: string; addressId: string };
let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
let kyle: Person;
let other: Person;
const ids: Record<string, string> = {};

before(async () => {
  server = await startTestServer('returns');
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
  await server.db.query('DELETE FROM orders');
  await server.db.query('DELETE FROM carts');
  await server.db.query(`UPDATE products SET status = 'ACTIVE'`);
  await server.db.query('UPDATE product_variants SET stock_qty = 20');
  server.mailer.sent.length = 0;
});

async function register(email: string): Promise<Person> {
  const details = { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true };
  const { body } = await server.post('/auth/signup', details);
  const verified = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  const token = verified.body.accessToken;
  const address = {
    label: 'Home', recipient: 'Kyle Garrick', phone: '+919876543210', street: '1 Main Road',
    city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India',
  };
  return { token, addressId: (await server.post('/addresses', address, token)).body.items[0].id };
}

const stockOf = async (sku: string) =>
  (await server.db.query('SELECT stock_qty FROM product_variants WHERE sku = $1', [sku])).rows[0].stock_qty;
const itemsOf = async ({ token } = kyle) => (await server.get('/orders', token)).body.items[0].items;

/** Orders and, unless told otherwise, delivers it. Gives the ids of the products in it. */
async function buy(what: Record<string, number>, { person = kyle, deliver = true } = {}) {
  for (const [sku, quantity] of Object.entries(what)) {
    await server.post('/cart/items', { variantId: ids[sku], quantity }, person.token);
  }
  const { summary } = (await server.get('/cart', person.token)).body;
  const request = { orderKey: randomUUID(), addressId: person.addressId, paymentMethod: 'COD', expectedTotal: summary.total };
  const [order] = (await server.post('/orders', request, person.token)).body.items;
  if (deliver) for (const step of ['ready', 'out', 'delivered']) await moveOrder(pool, order.number, step);
  await server.db.query('UPDATE order_emails SET next_try_at = NULL');
  return { number: order.number as string, itemId: order.items[0].id as string, items: order.items };
}
const askReturn = (itemId: string, reason: unknown = 'DOES_NOT_FIT', { token } = kyle) =>
  server.post(`/orders/items/${itemId}/return`, { reason }, token);
const askExchange = (itemId: string, sku = SHIRT_L, { token } = kyle) =>
  server.post(`/orders/items/${itemId}/exchange`, { variantId: ids[sku] }, token);
const keep = (itemId: string, { token } = kyle) => server.post(`/orders/items/${itemId}/keep`, {}, token);
const move = async (number: string, ...steps: string[]) => {
  for (const step of steps) await moveRequest(pool, number, step);
};
const subjects = async (to: string) => {
  server.mailer.sent.length = 0;
  await server.sendOrderEmails();
  return server.mails(to).map((mail) => mail.subject);
};

test('needs a login', async () => {
  for (const path of ['return', 'exchange', 'keep']) {
    assert.equal((await server.post(`/orders/items/${randomUUID()}/${path}`, {})).status, 401);
  }
});

test('a return, from asking to the money back', async () => {
  const { itemId, number } = await buy({ [SHIRT_M]: 2 });
  const [before] = await itemsOf();
  assert.deepEqual(before.refund, { amount: 3400 - 500 + 272, currency: 'USD' }); // paid 46.72, of which 15 shipping
  const daysLeft = (Date.parse(before.returnUntil) - Date.now()) / 86_400_000;
  assert.ok(daysLeft > 6.9 && daysLeft <= 7);

  const { status, body } = await askReturn(itemId);
  assert.equal(status, 201);
  const [{ request, returnUntil }] = body.items[0].items;
  assert.equal(returnUntil, null);
  assert.match(request.number, /^SR-\d{4}-\d{7}$/);
  assert.match(request.expectedAt, /T08:30:00.000Z$/); // 2 PM in India
  assert.deepEqual(
    [request.type, request.newSize, request.pickupAt, request.finishedAt, request.rejectedAt],
    ['RETURN', null, null, null, null],
  );
  assert.equal(await stockOf(SHIRT_M), 18);

  const [text] = await openRequests(pool);
  assert.match(text ?? '', /return \(DOES_NOT_FIT\) {2}NEW {2}from order SS-/);
  assert.match(text ?? '', /get 2 x SKELETON-PRINT-T-SHIRT-M, then type: pickup/);
  assert.match(text ?? '', /\+919876543210, 1 Main Road, Pune/);

  await assert.rejects(moveRequest(pool, request.number, 'refunded'), /not that far/);
  await assert.rejects(moveRequest(pool, request.number, 'sent'), /is a return/);
  await assert.rejects(moveRequest(pool, request.number, 'toString'), /is a return/);
  await move(request.number, 'pickup', 'received');
  await assert.rejects(moveRequest(pool, request.number, 'received'), /already back/);
  assert.match((await openRequests(pool))[0] ?? '', /give \$31\.72 back in cash/);
  assert.equal(await stockOf(SHIRT_M), 18); // not before it was checked
  await move(request.number, 'refunded');
  assert.equal(await stockOf(SHIRT_M), 20);
  assert.ok((await itemsOf())[0].request.finishedAt);
  assert.deepEqual(await openRequests(pool), []);
  await assert.rejects(rejectRequest(pool, request.number, 'too late'), /too far/);
  await assert.rejects(moveRequest(pool, 'SR-0000-0000000', 'pickup'), /There is no request/);
  assert.ok(number);
});

test('an exchange keeps the new size apart, and puts the old one back at the end', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 2 });
  const { status, body } = await askExchange(itemId);
  assert.equal(status, 201);
  const { request } = body.items[0].items[0];
  assert.deepEqual([request.type, request.newSize], ['EXCHANGE', 'L']);
  assert.deepEqual([await stockOf(SHIRT_M), await stockOf(SHIRT_L)], [18, 18]);
  await assert.rejects(moveRequest(pool, request.number, 'refunded'), /is an exchange/);
  await move(request.number, 'pickup', 'received');
  assert.match((await openRequests(pool))[0] ?? '', /send 2 x SKELETON-PRINT-T-SHIRT-L/);
  await move(request.number, 'sent');
  await assert.rejects(rejectRequest(pool, request.number, 'too late'), /too far/);
  await move(request.number, 'delivered');
  assert.deepEqual([await stockOf(SHIRT_M), await stockOf(SHIRT_L)], [20, 18]);
});

test('only another size of the same product, for sale and with enough in stock', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 2 });
  for (const sku of [SHIRT_M, TEE_L, BAG]) assert.equal((await askExchange(itemId, sku)).body.error.code, 'OUT_OF_STOCK', sku);
  await server.db.query('UPDATE product_variants SET stock_qty = 1 WHERE sku = $1', [SHIRT_L]);
  assert.equal((await askExchange(itemId)).status, 422);
  await server.db.query('UPDATE product_variants SET stock_qty = 20 WHERE sku = $1', [SHIRT_L]);
  await server.db.query(`UPDATE products SET status = 'ARCHIVED'`);
  assert.equal((await askExchange(itemId)).status, 422);
  assert.equal(await stockOf(SHIRT_L), 20);
  assert.equal((await itemsOf())[0].request, null);
  assert.equal((await askReturn(itemId)).status, 201); // a return is still possible
});

test('two people cannot both get the last one of a size', async () => {
  const mine = await buy({ [SHIRT_M]: 1 });
  const theirs = await buy({ [SHIRT_M]: 1 }, { person: other });
  await server.db.query('UPDATE product_variants SET stock_qty = 1 WHERE sku = $1', [SHIRT_L]);
  const answers = await Promise.all([askExchange(mine.itemId), askExchange(theirs.itemId, SHIRT_L, other)]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 422]);
  assert.equal(await stockOf(SHIRT_L), 0);
});

test('only after delivery, for seven days, and not when it was cancelled', async () => {
  const { number, items } = await buy({ [SHIRT_M]: 1, [BAG]: 1 }, { deliver: false });
  assert.equal((await askReturn(items[0].id)).body.error.code, 'NOT_DELIVERED');
  await server.post(`/orders/items/${items[1].id}/cancel`, { reason: 'MISTAKE' }, kyle.token);
  for (const step of ['ready', 'out', 'delivered']) await moveOrder(pool, number, step);
  assert.equal((await askReturn(items[1].id)).body.error.code, 'NOT_DELIVERED');
  assert.equal((await itemsOf())[1].returnUntil, null);

  const age = (interval: string) =>
    server.db.query(`UPDATE orders SET delivered_at = now() - interval '${interval}'`);
  await age('7 days 1 minute');
  assert.equal((await askReturn(items[0].id)).body.error.code, 'RETURN_TOO_LATE');
  assert.equal((await askExchange(items[0].id)).body.error.code, 'RETURN_TOO_LATE');
  await age('6 days 23 hours');
  assert.equal((await askReturn(items[0].id)).status, 201);
});

test('many taps give one request, and it cannot be both', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  const answers = await Promise.all(Array.from({ length: 6 }, () => askExchange(itemId)));
  assert.deepEqual(answers.map(({ status }) => status), Array(6).fill(201));
  assert.equal(await stockOf(SHIRT_L), 19);
  assert.equal((await openRequests(pool)).length, 1);
  assert.equal((await askReturn(itemId)).body.error.code, 'REQUEST_EXISTS');
  assert.deepEqual([(await subjects(KYLE)).length, server.mails(SHOP).length], [1, 1]);
});

test('the customer can stop it until the courier leaves, and ask again', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  await askExchange(itemId);
  const answers = await Promise.all([keep(itemId), keep(itemId)]);
  assert.deepEqual(answers.map(({ status }) => status), [200, 200]);
  assert.equal(answers[1]?.body.items[0].items[0].request, null);
  assert.ok(answers[1]?.body.items[0].items[0].returnUntil);
  assert.equal(await stockOf(SHIRT_L), 20);
  assert.deepEqual(await openRequests(pool), []);

  const { request } = (await askReturn(itemId)).body.items[0].items[0];
  await move(request.number, 'pickup');
  const late = await keep(itemId);
  assert.equal(late.status, 409);
  assert.equal(late.body.error.code, 'REQUEST_NOT_CANCELLABLE');
});

test('the shop can say no, with a reason', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  const { request } = (await askExchange(itemId)).body.items[0].items[0];
  await assert.rejects(rejectRequest(pool, request.number, ' '), /Say why/);
  await move(request.number, 'pickup', 'received');
  await rejectRequest(pool, request.number, 'It was worn.');
  assert.deepEqual([await stockOf(SHIRT_M), await stockOf(SHIRT_L)], [19, 20]);
  const [item] = await itemsOf();
  assert.equal(item.request.rejectReason, 'It was worn.');
  assert.equal(item.returnUntil, null);
  assert.equal((await askReturn(itemId)).body.error.code, 'REQUEST_EXISTS');
  await assert.rejects(moveRequest(pool, request.number, 'sent'), /was stopped/);
  assert.deepEqual(await subjects(KYLE), ['We cannot accept your exchange']);
  assert.match(server.mails(KYLE)[0]?.text ?? '', /The reason: It was worn\.\n\nWe will bring the item back/);
});

test('something faulty does not go back in stock', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  const { request } = (await askReturn(itemId, 'FAULTY')).body.items[0].items[0];
  await move(request.number, 'pickup', 'received');
  assert.match(await moveRequest(pool, request.number, 'refunded'), /faulty/);
  assert.equal(await stockOf(SHIRT_M), 19);
});

test('nobody sends back something of someone else, and wrong requests are refused', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  assert.equal((await askReturn(itemId, 'FAULTY', other)).status, 404);
  assert.equal((await askExchange(itemId, SHIRT_L, other)).status, 404);
  assert.equal((await keep(itemId, other)).status, 404);
  assert.equal((await askReturn(randomUUID())).status, 404);
  assert.equal((await askReturn(itemId, 'because')).status, 400);
  assert.equal((await askReturn('1')).status, 400);
  assert.equal((await server.post(`/orders/items/${itemId}/exchange`, {}, kyle.token)).status, 400);
  assert.equal(await stockOf(SHIRT_L), 20);
});

test('the emails of a return', async () => {
  const { itemId, number } = await buy({ [SHIRT_M]: 2 });
  const { request } = (await askReturn(itemId)).body.items[0].items[0];
  assert.deepEqual(await subjects(KYLE), ['Your return request for Skeleton print T-shirt']);
  assert.match(server.mails(KYLE)[0]?.text ?? '', /return 2 x Skeleton print T-shirt, size M from order SS-[^]*\$31\.72 back in cash[^]*1 Main Road/);
  const [forShop] = server.mails(SHOP);
  assert.equal(forShop?.subject, `New return ${request.number}`);
  for (const part of ['2 x SKELETON-PRINT-T-SHIRT-M', number, 'does not fit', '1 Main Road', `${request.number} pickup`]) {
    assert.ok(forShop?.text.includes(part), part);
  }
  const heard: string[] = [];
  for (const step of ['pickup', 'received', 'refunded']) {
    await move(request.number, step);
    heard.push(...(await subjects(KYLE)));
    assert.equal(server.mails(SHOP).length, 0);
  }
  assert.deepEqual(heard, ['We are coming to pick up Skeleton print T-shirt', 'We received Skeleton print T-shirt', 'You got $31.72 back']);
});

test('the emails of an exchange, without the steps that are already over', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  const { request } = (await askExchange(itemId)).body.items[0].items[0];
  assert.equal((await subjects(KYLE)).length, 1);
  assert.match(server.mails(KYLE)[0]?.text ?? '', /We keep size L apart/);
  assert.match(server.mails(SHOP)[0]?.text ?? '', /New size: SKELETON-PRINT-T-SHIRT-L/);
  await move(request.number, 'pickup', 'received', 'sent');
  assert.deepEqual(await subjects(KYLE), ['Size L is on its way']);
  await move(request.number, 'delivered');
  assert.deepEqual(await subjects(KYLE), ['Your exchange is finished']);
});

test('stopping it tells the shop, and only what is still true', async () => {
  const { itemId } = await buy({ [SHIRT_M]: 1 });
  const { request } = (await askReturn(itemId)).body.items[0].items[0];
  await keep(itemId);
  assert.deepEqual(await subjects(KYLE), []);
  assert.deepEqual(server.mails(SHOP).map(({ subject }) => subject), [`Stopped: return ${request.number}`]);
});

test('after deleting an account the pickup still happens, and then the address is forgotten', async () => {
  const leaver = await register('leaver@email.com');
  const { itemId } = await buy({ [SHIRT_M]: 1 }, { person: leaver });
  const { request } = (await askReturn(itemId, 'CHANGED_MIND', leaver)).body.items[0].items[0];
  assert.equal((await server.post('/me', { password: PASSWORD }, leaver.token, 'DELETE')).status, 204);
  const street = async () => (await server.db.query('SELECT street FROM orders')).rows[0].street;
  await move(request.number, 'pickup', 'received');
  assert.equal(await street(), '1 Main Road');
  await move(request.number, 'refunded');
  assert.equal(await street(), null);
});
