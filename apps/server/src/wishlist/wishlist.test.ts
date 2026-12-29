import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';

const PASSWORD = 'S3cure!pass';
const SHIRT = 'skeleton-print-t-shirt';
const BAG = 'quilted-shoulder-bag';
let server: Awaited<ReturnType<typeof startTestServer>>;
let kyle: string;
let other: string;

before(async () => {
  server = await startTestServer('wishlist');
  const pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool).finally(() => pool.end());
  kyle = await register('kyle@email.com');
  other = await register('other@email.com');
});
after(() => server?.stop());
beforeEach(async () => {
  await server.db.query('DELETE FROM wishlist_items');
  await server.db.query(`UPDATE products SET status = 'ACTIVE'`);
});

async function register(email: string): Promise<string> {
  const { body } = await server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true });
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) })).body.accessToken;
}
const add = (slug: string, token: string | undefined = kyle) => server.post(`/wishlist/${slug}`, {}, token, 'PUT');
const remove = (slug: string, token = kyle) => server.post(`/wishlist/${slug}`, {}, token, 'DELETE');
const read = async (token = kyle) => (await server.get('/wishlist', token)).body.items;

test('needs a login', async () => {
  assert.equal((await server.get('/wishlist')).status, 401);
  for (const method of ['PUT', 'DELETE']) assert.equal((await server.post(`/wishlist/${BAG}`, {}, undefined, method)).status, 401);
});

test('adds and removes, the newest first, and only for this person', async () => {
  assert.deepEqual(await read(), []);
  assert.deepEqual((await add(SHIRT)).body, { items: [SHIRT] });
  assert.deepEqual((await add(BAG)).body, { items: [BAG, SHIRT] });
  assert.deepEqual(await read(other), []);
  await remove(SHIRT, other);
  assert.deepEqual(await read(), [BAG, SHIRT]);
  assert.deepEqual((await remove(BAG)).body, { items: [SHIRT] });
});

test('doing it twice is fine, also at the same moment', async () => {
  const answers = await Promise.all(Array.from({ length: 6 }, () => add(SHIRT)));
  assert.ok(answers.every(({ status }) => status === 200));
  assert.deepEqual(await read(), [SHIRT]);
  for (let i = 0; i < 2; i++) assert.deepEqual((await remove(SHIRT)).body, { items: [] });
});

test('a product that leaves the shop is hidden, and comes back with it', async () => {
  await add(SHIRT);
  await add(BAG);
  await server.db.query(`UPDATE products SET status = 'ARCHIVED' WHERE slug = $1`, [SHIRT]);
  assert.deepEqual(await read(), [BAG]);
  assert.equal((await add(SHIRT)).status, 404);
  await server.db.query(`UPDATE products SET status = 'ACTIVE'`);
  assert.deepEqual(await read(), [BAG, SHIRT]);
});

test('refuses products that do not exist', async () => {
  assert.equal((await add('nothing-like-this')).body.error.code, 'PRODUCT_NOT_FOUND');
  for (const slug of ['A%20B', '%00', 'x'.repeat(101), "'--"]) assert.equal((await add(slug)).status, 400, slug);
});

test('stops at 200, also with many at once', async () => {
  await server.db.query(
    `INSERT INTO products (id, slug, title, description, brand_id, price_minor, original_price_minor, currency, status)
     SELECT gen_random_uuid(), 'many-' || n, 'Many', 'Many', (SELECT id FROM brands LIMIT 1), 100, 100, 'USD', 'ACTIVE'
     FROM generate_series(1, 199) n`,
  );
  await server.db.query(
    `INSERT INTO wishlist_items (user_id, product_id)
     SELECT (SELECT id FROM users WHERE email = 'kyle@email.com'), id FROM products WHERE slug LIKE 'many-%'`,
  );
  const answers = await Promise.all([SHIRT, BAG, 'classic-blue-shirt'].map((slug) => add(slug)));
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 422, 422]);
  assert.equal((await read()).length, 200);
  assert.equal((await add('many-1')).status, 200); // already there
});

test('is gone when the account is deleted', async () => {
  const token = await register('gone@email.com');
  await add(SHIRT, token);
  await server.post('/me', { password: PASSWORD }, token, 'DELETE');
  assert.equal((await server.db.query('SELECT 1 FROM wishlist_items')).rowCount, 0);
});
