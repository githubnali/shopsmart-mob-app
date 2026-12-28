import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';
import { moveOrder, openOrders } from './shop.js';

type Person = { token: string; addressId: string; email: string };

const PASSWORD = 'S3cure!pass';
const SHIRT_M = 'SKELETON-PRINT-T-SHIRT-M'; // $17
const TEE_M = 'FASHION-STYLE-PLAIN-T-SHIRT-M'; // $24
const BAG = 'QUILTED-SHOULDER-BAG'; // $145

let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
let kyle: Person;
let other: Person;
const ids: Record<string, string> = {};

before(async () => {
  server = await startTestServer('orders');
  pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  const { rows } = await server.db.query('SELECT id, sku FROM product_variants');
  for (const { id, sku } of rows) ids[sku] = id;
  kyle = await register('kyle@email.com');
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
  await server.db.query(`UPDATE products SET price_minor = 1700 WHERE slug = 'skeleton-print-t-shirt'`);
  for (const sku of [SHIRT_M, TEE_M, BAG]) await setStock(sku, 20);
});

const address = {
  label: 'Home',
  recipient: 'Kyle Garrick',
  phone: '+919876543210',
  street: '1 Main Road',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
  country: 'India',
};

async function register(email: string): Promise<Person> {
  const details = { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true };
  const { body } = await server.post('/auth/signup', details);
  const verified = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  const token = verified.body.accessToken;
  const saved = await server.post('/addresses', address, token);
  return { token, email, addressId: saved.body.items[0].id };
}

const setStock = (sku: string, quantity: number) =>
  server.db.query('UPDATE product_variants SET stock_qty = $2 WHERE sku = $1', [sku, quantity]);
const stockOf = async (sku: string) =>
  (await server.db.query('SELECT stock_qty FROM product_variants WHERE sku = $1', [sku])).rows[0].stock_qty;
const add = (sku: string, quantity = 1, { token } = kyle) =>
  server.post('/cart/items', { variantId: ids[sku], quantity }, token);
const cartOf = async ({ token } = kyle) => (await server.get('/cart', token)).body;
const ordersOf = async ({ token } = kyle) => (await server.get('/orders', token)).body.items;

/** Orders the cart as the app does it. `changes` replaces parts of the request. */
async function place(person = kyle, changes: object = {}) {
  const { summary } = await cartOf(person);
  const request = {
    orderKey: randomUUID(),
    addressId: person.addressId,
    paymentMethod: 'COD',
    expectedTotal: summary.total,
    ...changes,
  };
  return server.post('/orders', request, person.token);
}
const cancel = (itemId: string, person = kyle, reason: unknown = 'CHANGED_MIND') =>
  server.post(`/orders/items/${itemId}/cancel`, { reason }, person.token);

test('needs a login', async () => {
  assert.equal((await server.get('/orders')).status, 401);
  assert.equal((await server.post('/orders', {})).status, 401);
  assert.equal((await server.post(`/orders/items/${randomUUID()}/cancel`, { reason: 'MISTAKE' })).status, 401);
});

test('turns the cart into an order, takes the stock and empties the cart', async () => {
  await add(TEE_M, 2);
  await add(SHIRT_M);
  const { summary } = await cartOf();
  const orderKey = randomUUID();
  const { status, body } = await place(kyle, { orderKey });
  assert.equal(status, 201);

  const [order] = body.items;
  assert.match(order.number, /^SS-\d{4}-\d{7}$/);
  assert.equal(order.orderKey, orderKey);
  assert.equal(order.paymentMethod, 'COD');
  assert.equal(order.coupon, 'FIRSTPURCHASE');
  assert.deepEqual(order.address, address);
  assert.deepEqual(order.summary, summary); // exactly what the person saw
  assert.deepEqual([order.readyAt, order.outForDeliveryAt, order.deliveredAt], [null, null, null]);
  assert.match(order.arrivesAt, /T08:30:00.000Z$/); // 2 PM in India
  const daysLeft = (Date.parse(order.arrivesAt) - Date.now()) / 86_400_000;
  assert.ok(daysLeft > 2.5 && daysLeft < 3.7, `${daysLeft} days`);

  const { id, ...item } = order.items[0];
  assert.ok(id);
  assert.deepEqual(item, {
    productId: 'fashion-style-plain-t-shirt',
    title: 'Fashion style plain T-shirt',
    size: 'M',
    photo: '/photos/tshirt-1.jpg',
    unitPrice: { amount: 2400, currency: 'USD' },
    lineTotal: { amount: 4800, currency: 'USD' },
    quantity: 2,
    cancelledAt: null,
    refund: { amount: 4800 - 369 + 384, currency: 'USD' },
    returnUntil: null,
    request: null,
  });
  assert.equal(order.items.length, 2);
  assert.deepEqual([await stockOf(TEE_M), await stockOf(SHIRT_M)], [18, 19]);
  assert.deepEqual((await cartOf()).items, []);
  assert.deepEqual(await ordersOf(), body.items); // it is really saved
});

test('the same order key never orders twice, also with ten taps at once', async () => {
  await add(SHIRT_M, 2);
  const orderKey = randomUUID();
  const { summary } = await cartOf();
  const answers = await Promise.all(
    Array.from({ length: 10 }, () => place(kyle, { orderKey, expectedTotal: summary.total })),
  );
  assert.deepEqual(answers.map(({ status }) => status), Array(10).fill(201));
  assert.equal((await ordersOf()).length, 1);
  assert.equal(await stockOf(SHIRT_M), 18);

  await add(TEE_M);
  await place(kyle, { orderKey }); // a late second try leaves the new cart alone
  assert.equal((await cartOf()).items.length, 1);
  assert.equal((await ordersOf()).length, 1);
});

test('two people cannot both buy the last one', async () => {
  await setStock(BAG, 1);
  await Promise.all([add(BAG, 1, kyle), add(BAG, 1, other)]);
  const answers = await Promise.all([place(kyle), place(other)]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 422]);
  const refused = answers.find(({ status }) => status === 422);
  assert.equal(refused?.body.error.code, 'OUT_OF_STOCK');
  assert.equal(await stockOf(BAG), 0);
  assert.equal((await ordersOf(kyle)).length + (await ordersOf(other)).length, 1);
});

test('two people who buy the same things in another order do not block each other', async () => {
  for (let round = 0; round < 5; round++) {
    for (const sku of [SHIRT_M, TEE_M, BAG]) await add(sku, 1, kyle);
    for (const sku of [BAG, TEE_M, SHIRT_M]) await add(sku, 1, other);
    const answers = await Promise.all([place(kyle), place(other)]);
    assert.deepEqual(answers.map(({ status }) => status), [201, 201]);
  }
  assert.equal(await stockOf(BAG), 10);
});

test('a changed price is shown first, and nothing is ordered', async () => {
  await add(SHIRT_M);
  const { summary } = await cartOf();
  await server.db.query(`UPDATE products SET price_minor = 1900 WHERE slug = 'skeleton-print-t-shirt'`);
  const { status, body } = await place(kyle, { expectedTotal: summary.total });
  assert.equal(status, 422);
  assert.equal(body.error.code, 'PRICE_CHANGED');
  assert.equal(body.error.message, 'Your total has changed to $30.52. Please check it and try again.');
  assert.equal(await stockOf(SHIRT_M), 20);
  assert.equal((await cartOf()).items.length, 1);
  assert.equal((await place()).status, 201); // now with the new total
});

test('refuses an empty cart, too little stock, and an address of someone else', async () => {
  assert.equal((await place()).body.error.code, 'CART_EMPTY');
  await add(SHIRT_M, 3);
  const strange = await place(kyle, { addressId: other.addressId });
  assert.equal(strange.status, 404);
  assert.equal(strange.body.error.code, 'ADDRESS_NOT_FOUND');
  await setStock(SHIRT_M, 2);
  assert.equal((await place()).body.error.code, 'OUT_OF_STOCK');
  await setStock(SHIRT_M, 20);
  await server.db.query(`UPDATE products SET status = 'ARCHIVED' WHERE slug = 'skeleton-print-t-shirt'`);
  assert.equal((await place()).body.error.code, 'OUT_OF_STOCK');
  assert.deepEqual(await ordersOf(), []);
  assert.equal(await stockOf(SHIRT_M), 20);
});

test('refuses wrong requests', async () => {
  await add(SHIRT_M);
  for (const changes of [
    { orderKey: 'abc' },
    { orderKey: undefined },
    { addressId: undefined },
    { paymentMethod: 'google-pay' }, // nobody can pretend to have paid
    { expectedTotal: undefined },
    { expectedTotal: { amount: 1.5, currency: 'USD' } },
    { expectedTotal: { amount: 100, currency: 'INR' } },
  ]) {
    assert.equal((await place(kyle, changes)).status, 400, JSON.stringify(changes));
  }
  const [item] = (await place()).body.items[0].items;
  assert.equal((await cancel(item.id, kyle, 'because')).status, 400);
  assert.equal((await cancel('1')).status, 400);
});

test('the first-order offer works once, but comes back when that order is cancelled', async () => {
  await add(SHIRT_M);
  const [order] = (await place()).body.items;
  await add(SHIRT_M);
  const cart = await cartOf();
  assert.equal(cart.coupon, null);
  assert.equal(cart.offers.find((offer: { code: string }) => offer.code === 'FIRSTPURCHASE').reason, 'Only for your first order');
  assert.equal(cart.summary.discount.amount, 0);
  assert.equal((await server.post('/cart/coupon', { code: 'FIRSTPURCHASE' }, kyle.token)).status, 422);

  await cancel(order.items[0].id);
  assert.equal((await cartOf()).coupon.code, 'FIRSTPURCHASE');
});

test('cancelling one item puts it back in stock and lowers what is left to pay', async () => {
  await add(TEE_M); // 24.00
  await add(SHIRT_M, 2); // 34.00
  const [order] = (await place()).body.items;
  assert.equal(order.summary.total.amount, 5800 + 1500 - 500 + 464);

  const { status, body } = await cancel(order.items[1].id);
  assert.equal(status, 200);
  const [changed] = body.items;
  assert.ok(changed.items[1].cancelledAt);
  assert.equal(changed.items[0].cancelledAt, null);
  assert.deepEqual(
    Object.values(changed.summary).map((money) => (money as { amount: number }).amount),
    [2400, 1500, 207, 192, 3885],
  );
  assert.deepEqual([await stockOf(TEE_M), await stockOf(SHIRT_M)], [19, 20]);

  const last = await cancel(order.items[0].id);
  assert.equal(last.body.items[0].summary.total.amount, 0); // no shipping for nothing
});

test('cancelling twice puts the stock back once', async () => {
  await add(SHIRT_M, 3);
  const [item] = (await place()).body.items[0].items;
  const answers = await Promise.all([cancel(item.id), cancel(item.id), cancel(item.id)]);
  assert.deepEqual(answers.map(({ status }) => status), [200, 200, 200]);
  assert.equal(await stockOf(SHIRT_M), 20);
});

test('nobody sees or cancels an order of someone else', async () => {
  await add(SHIRT_M);
  const [item] = (await place()).body.items[0].items;
  assert.deepEqual(await ordersOf(other), []);
  assert.equal((await cancel(item.id, other)).status, 404);
  assert.equal((await cancel(randomUUID())).status, 404);
  assert.equal(await stockOf(SHIRT_M), 19);
});

test('an order keeps its own copy of the products and the address', async () => {
  await add(SHIRT_M);
  const before = (await place()).body.items;
  await server.db.query(`UPDATE products SET price_minor = 1600, status = 'ARCHIVED' WHERE slug = 'skeleton-print-t-shirt'`);
  await server.post(`/addresses/${kyle.addressId}`, { ...address, street: '2 New Road' }, kyle.token, 'PUT');
  assert.deepEqual(await ordersOf(), before);
  await server.post(`/addresses/${kyle.addressId}`, address, kyle.token, 'PUT');
});

test('the shop moves an order step by step, and it cannot be cancelled once it has left', async () => {
  await add(SHIRT_M, 2);
  const [{ number, items }] = (await place()).body.items;
  const [text] = await openOrders(pool);
  assert.match(text ?? '', /NEW {2}collect \$46\.72 in cash/);
  assert.match(text ?? '', /Kyle Garrick, \+919876543210, 1 Main Road, Pune/);
  assert.match(text ?? '', /2 x SKELETON-PRINT-T-SHIRT-M/);

  await assert.rejects(moveOrder(pool, number, 'delivered'), /not that far/);
  await assert.rejects(moveOrder(pool, number, 'lost'), /Unknown step/);
  await assert.rejects(moveOrder(pool, 'SS-0000-0000000', 'ready'), /There is no order/);
  await moveOrder(pool, number, 'ready');
  await assert.rejects(moveOrder(pool, number, 'ready'), /already ready/);
  assert.ok((await ordersOf())[0].readyAt);
  await moveOrder(pool, number, 'out');

  const refused = await cancel(items[0].id);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'ORDER_NOT_CANCELLABLE');
  assert.equal(await stockOf(SHIRT_M), 18);

  await moveOrder(pool, number, 'delivered');
  assert.ok((await ordersOf())[0].deliveredAt);
  assert.deepEqual(await openOrders(pool), []);
});

test('a cancelled order is no longer in the list of the shop', async () => {
  await add(SHIRT_M);
  const [{ number, items }] = (await place()).body.items;
  await cancel(items[0].id);
  assert.deepEqual(await openOrders(pool), []);
  await assert.rejects(moveOrder(pool, number, 'ready'), /was cancelled/);
});

test('after deleting an account the parcel still arrives, and then the address is forgotten', async () => {
  const leaver = await register('leaver@email.com');
  await add(SHIRT_M, 1, leaver);
  const [{ number }] = (await place(leaver)).body.items;
  assert.equal((await server.post('/me', { password: PASSWORD }, leaver.token, 'DELETE')).status, 204);

  const read = async () =>
    (await server.db.query('SELECT user_id, recipient, phone, street, city FROM orders WHERE number = $1', [number])).rows[0];
  assert.equal((await read()).user_id, null);
  assert.equal((await read()).street, '1 Main Road'); // the courier still needs it
  for (const step of ['ready', 'out', 'delivered']) await moveOrder(pool, number, step);
  assert.deepEqual(await read(), { user_id: null, recipient: null, phone: null, street: null, city: 'Pune' });
});
