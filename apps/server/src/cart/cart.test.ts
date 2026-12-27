import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
let kyle: string;
let other: string;
/** One size of a product, by the code on its label. */
const ids: Record<string, string> = {};

before(async () => {
  server = await startTestServer('cart');
  const pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool).finally(() => pool.end());
  const { rows } = await server.db.query('SELECT id, sku FROM product_variants');
  for (const { id, sku } of rows) ids[sku] = id;
  kyle = await register('kyle@email.com');
  other = await register('other@email.com');
});
after(() => server?.stop());

const SHIRT_M = 'SKELETON-PRINT-T-SHIRT-M'; // $17, 20 left
const TEE_M = 'FASHION-STYLE-PLAIN-T-SHIRT-M'; // $24, 20 left
const BAG = 'QUILTED-SHOULDER-BAG'; // $145, 4 left
const SOLD_OUT = 'BLUE-TOTE-BAG';

beforeEach(async () => {
  await server.db.query('DELETE FROM carts');
  await server.db.query(`UPDATE products SET status = 'ACTIVE'`);
  await stock(SHIRT_M, 20);
  await stock(BAG, 4);
});

async function register(email: string): Promise<string> {
  const { body } = await server.post('/auth/signup', {
    fullName: 'Kyle Garrick',
    email,
    password: 'S3cure!pass',
    termsAccepted: true,
  });
  const verified = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  return verified.body.accessToken;
}

const stock = (sku: string, quantity: number) =>
  server.db.query('UPDATE product_variants SET stock_qty = $2 WHERE sku = $1', [sku, quantity]);
const add = (sku: string, quantity?: number, token = kyle) =>
  server.post('/cart/items', { variantId: ids[sku], quantity }, token);
const setQuantity = (sku: string, quantity: unknown, token = kyle) =>
  server.post(`/cart/items/${ids[sku]}`, { quantity }, token, 'PATCH');
const remove = (path: string, token = kyle) => server.post(path, {}, token, 'DELETE');
const read = async (token = kyle) => (await server.get('/cart', token)).body;
const quantities = (cart: { items: { quantity: number }[] }) => cart.items.map((item) => item.quantity);

test('needs a login', async () => {
  assert.equal((await server.get('/cart')).status, 401);
  assert.equal((await server.post('/cart/items', { variantId: ids[BAG] })).status, 401);
});

test('a new person has an empty cart that costs nothing', async () => {
  const cart = await read();
  assert.deepEqual(cart.items, []);
  assert.equal(cart.summary.total.amount, 0);
  assert.equal(cart.canCheckout, false);
});

test('adds items and works out the bill from the prices in the database', async () => {
  await add(TEE_M, 2);
  // Prices sent along are ignored.
  const extra = { variantId: ids[SHIRT_M], price: 1, unitPrice: { amount: 1 } };
  const { status, body } = await server.post('/cart/items', extra, kyle);
  assert.equal(status, 200);
  assert.deepEqual(body.items[0], {
    variantId: ids[TEE_M],
    productId: 'fashion-style-plain-t-shirt',
    title: 'Fashion style plain T-shirt',
    description: 'Keep it cool this season with this soft, plain cotton T-shirt.',
    size: 'M',
    photo: '/photos/tshirt-1.jpg',
    unitPrice: { amount: 2400, currency: 'USD' },
    lineTotal: { amount: 4800, currency: 'USD' },
    quantity: 2,
    maxQuantity: 10,
    problem: null,
  });
  assert.deepEqual(body.summary, {
    itemTotal: { amount: 6500, currency: 'USD' },
    shipping: { amount: 1500, currency: 'USD' },
    discount: { amount: 500, currency: 'USD' },
    tax: { amount: 520, currency: 'USD' },
    total: { amount: 8020, currency: 'USD' },
  });
  assert.equal(body.canCheckout, true);
  assert.deepEqual(await read(), body); // it is really saved
});

test('nobody sees or changes the cart of someone else', async () => {
  await add(BAG);
  assert.deepEqual((await read(other)).items, []);
  assert.equal((await setQuantity(BAG, 2, other)).body.error.code, 'NOT_IN_CART');
  await remove(`/cart/items/${ids[BAG]}`, other);
  await remove('/cart', other);
  assert.deepEqual(quantities(await read()), [1]);
});

test('adding the same size again raises its quantity', async () => {
  await add(SHIRT_M);
  await add(SHIRT_M, 3);
  assert.deepEqual(quantities(await read()), [4]);
});

test('ten quick taps are all counted', async () => {
  const answers = await Promise.all(Array.from({ length: 12 }, () => add(SHIRT_M)));
  assert.equal(answers.filter((answer) => answer.status === 200).length, 10);
  assert.deepEqual(quantities(await read()), [10]);
});

test('nobody can have more than there is', async () => {
  assert.equal((await add(BAG, 4)).status, 200);
  const more = await add(BAG);
  assert.equal(more.status, 422);
  assert.equal(more.body.error.code, 'OUT_OF_STOCK');
  assert.equal(more.body.error.message, 'Sorry, we have only 4 left. You already have 4 in your cart.');
  assert.equal((await setQuantity(BAG, 5)).body.error.message, 'Sorry, we have only 4 left.');
  assert.deepEqual(quantities(await read()), [4]);
  assert.equal((await add(SOLD_OUT)).body.error.message, 'Sorry, this is sold out.');
});

test('at most 10 of one item', async () => {
  await add(SHIRT_M, 10);
  assert.equal((await add(SHIRT_M)).body.error.code, 'TOO_MANY');
});

test('refuses what cannot be right', async () => {
  await add(SHIRT_M);
  for (const quantity of [0, -1, 1.5, 11, '2', null]) assert.equal((await setQuantity(SHIRT_M, quantity)).status, 400);
  assert.equal((await add(SHIRT_M, -1)).status, 400);
  assert.equal((await server.post('/cart/items', { variantId: 'x' }, kyle)).status, 400);
  assert.equal((await server.post('/cart/items/x', {}, kyle, 'DELETE')).status, 400);
  const unknown = { variantId: '01a2b789-6723-71fe-bf5d-a2485dc5656e' };
  assert.equal((await server.post('/cart/items', unknown, kyle)).body.error.code, 'PRODUCT_NOT_FOUND');
  assert.deepEqual(quantities(await read()), [1]);
});

test('changes and removes items', async () => {
  await add(SHIRT_M, 5);
  await add(BAG);
  assert.deepEqual(quantities((await setQuantity(SHIRT_M, 2)).body), [2, 1]);
  assert.deepEqual(quantities((await remove(`/cart/items/${ids[SHIRT_M]}`)).body), [1]);
  assert.equal((await remove(`/cart/items/${ids[SHIRT_M]}`)).status, 200); // twice is fine
  assert.deepEqual((await remove('/cart')).body.items, []);
});

test('warns when stock runs out while something is in the cart', async () => {
  await add(SHIRT_M, 5);
  await add(BAG);
  await stock(SHIRT_M, 3);
  await stock(BAG, 0);
  const cart = await read();
  assert.deepEqual(
    cart.items.map((item: { problem: string; maxQuantity: number }) => [item.problem, item.maxQuantity]),
    [['NOT_ENOUGH', 3], ['SOLD_OUT', 0]],
  );
  assert.equal(cart.canCheckout, false);
  assert.equal(cart.summary.itemTotal.amount, 5 * 1700); // the bag is not charged

  await remove(`/cart/items/${ids[BAG]}`);
  assert.equal((await setQuantity(SHIRT_M, 3)).body.canCheckout, true);
});

test('what is taken out of the shop counts as sold out', async () => {
  await add(BAG);
  await server.db.query(`UPDATE products SET status = 'ARCHIVED' WHERE slug = 'quilted-shoulder-bag'`);
  assert.equal((await read()).items[0].problem, 'SOLD_OUT');
  assert.equal((await add(BAG)).body.error.code, 'PRODUCT_NOT_FOUND');
});

test('a new price counts at once', async () => {
  await add(SHIRT_M);
  await server.db.query(`UPDATE products SET price_minor = 1550 WHERE slug = 'skeleton-print-t-shirt'`);
  const { summary } = await read();
  await server.db.query(`UPDATE products SET price_minor = 1700 WHERE slug = 'skeleton-print-t-shirt'`);
  assert.equal(summary.itemTotal.amount, 1550);
});

test('offers: choose one, take it off, and forget it when the cart is emptied', async () => {
  await add(BAG, 2); // $290
  assert.equal((await read()).coupon.code, 'STYLE10');
  const chosen = await server.post('/cart/coupon', { code: ' freeship ' }, kyle);
  assert.equal(chosen.body.coupon.code, 'FREESHIP');
  assert.equal(chosen.body.summary.discount.amount, 1500);

  assert.equal((await remove('/cart/coupon')).body.coupon, null);
  assert.equal((await read()).summary.discount.amount, 0);

  await remove('/cart');
  await add(BAG, 2);
  assert.equal((await read()).coupon.code, 'STYLE10');
});

test('offers: refuses unknown codes and codes that do not fit', async () => {
  await add(SHIRT_M);
  const unknown = await server.post('/cart/coupon', { code: 'FREE100' }, kyle);
  assert.deepEqual([unknown.status, unknown.body.error.code], [422, 'COUPON_INVALID']);
  const tooSmall = await server.post('/cart/coupon', { code: 'STYLE10' }, kyle);
  assert.equal(tooSmall.body.error.message, 'Add $83 more to use this offer.');
  assert.equal((await server.post('/cart/coupon', { code: 'none' }, kyle)).status, 422);
});
