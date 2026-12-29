import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { changeStaff } from '../admin/staff.js';
import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';
import { shortName } from './reviews.service.js';

const PASSWORD = 'S3cure!pass';
const SHIRT = 'skeleton-print-t-shirt';
const BAG = 'quilted-shoulder-bag';
let server: Awaited<ReturnType<typeof startTestServer>>;
const tokens: Record<string, string> = {};

before(async () => {
  server = await startTestServer('reviews');
  const pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  for (const [name, fullName] of Object.entries({ kyle: 'Kyle Garrick', asha: 'Asha', olivia: 'Olivia Shop' })) {
    const email = `${name}@email.com`;
    const { body } = await server.post('/auth/signup', { fullName, email, password: PASSWORD, termsAccepted: true });
    tokens[name] = (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) })).body.accessToken;
  }
  await changeStaff(pool, 'add', 'olivia@email.com');
  await pool.end();
});
after(() => server?.stop());
beforeEach(async () => {
  await server.db.query('DELETE FROM reviews');
  await server.db.query('DELETE FROM orders');
});

/** Puts an order straight in the database, because only its state matters here. */
async function bought(name: string, slug: string, { delivered = true, cancelled = false } = {}) {
  const id = randomUUID();
  await server.db.query(
    `INSERT INTO orders (id, number, user_id, order_key, payment_method, currency, shipping_minor, city, state, country,
                         arrives_at, ready_at, out_for_delivery_at, delivered_at)
     SELECT $1::uuid, $1::text, id, gen_random_uuid(), 'COD', 'USD', 0, 'Pune', 'Maharashtra', 'India', now(), now(), now(),
            CASE WHEN $3 THEN now() END FROM users WHERE email = $2`,
    [id, `${name}@email.com`, delivered],
  );
  await server.db.query(
    `INSERT INTO order_items (id, order_id, product_slug, sku, title, unit_price_minor, quantity, discount_minor, tax_minor, cancelled_at)
     VALUES (gen_random_uuid(), $1, $2, 'X', 'X', 100, 1, 0, 0, CASE WHEN $3 THEN now() END)`,
    [id, slug, cancelled],
  );
}
const save = (name: string, stars: unknown, text?: string, slug = SHIRT) =>
  server.post(`/products/${slug}/reviews`, { stars, text }, tokens[name], 'PUT');
const read = async (name: string, slug = SHIRT) => (await server.get(`/products/${slug}/reviews`, tokens[name])).body;

test('needs a login, and a product that is for sale', async () => {
  assert.equal((await server.get(`/products/${SHIRT}/reviews`)).status, 401);
  assert.equal((await save('kyle', 5, '', 'nothing-like-this')).body.error.code, 'PRODUCT_NOT_FOUND');
});

test('only for people who got the product', async () => {
  assert.equal((await save('kyle', 5)).body.error.code, 'NOT_BOUGHT');
  await bought('kyle', SHIRT, { delivered: false });
  await bought('kyle', SHIRT, { cancelled: true });
  await bought('kyle', BAG);
  await bought('asha', SHIRT);
  assert.equal((await save('kyle', 5)).status, 403);
  await bought('kyle', SHIRT);
  assert.equal((await save('kyle', 5)).status, 200);
});

test('counts the stars and shows other people a short name', async () => {
  assert.deepEqual(await read('kyle'), { rating: null, mine: null, items: [] });
  for (const name of ['kyle', 'asha']) await bought(name, SHIRT);
  await save('kyle', 5, '  Very soft.\r\nI like it  ');
  await save('asha', 2);
  const kyle = await read('kyle');
  assert.deepEqual(kyle.rating, { score: 3.5, count: 2, spread: [1, 0, 0, 1, 0] });
  assert.equal(kyle.mine.text, 'Very soft.\nI like it');
  assert.deepEqual(kyle.items, []); // Asha gave only stars
  const asha = await read('asha');
  assert.equal(asha.mine.stars, 2);
  assert.deepEqual([asha.items[0].name, asha.items[0].text], ['Kyle G.', 'Very soft.\nI like it']);
  assert.ok(!JSON.stringify(asha).includes('Garrick'));
});

test('one for each person: a new one replaces the old one, also at the same moment', async () => {
  await bought('kyle', SHIRT);
  await Promise.all([1, 2, 3, 4].map((stars) => save('kyle', stars, 'Fine')));
  await save('kyle', 4, 'Better');
  assert.deepEqual((await read('kyle')).rating, { score: 4, count: 1, spread: [0, 1, 0, 0, 0] });
  const { body } = await server.post(`/products/${SHIRT}/reviews`, {}, tokens.kyle, 'DELETE');
  assert.deepEqual(body, { rating: null, mine: null, items: [] });
});

test('refuses strange stars and texts', async () => {
  await bought('kyle', SHIRT);
  for (const stars of [0, 6, 2.5, '5', null]) assert.equal((await save('kyle', stars)).status, 400, String(stars));
  for (const text of ['x'.repeat(501), 'a\u0000b']) assert.equal((await save('kyle', 5, text)).status, 400);
});

test('the shop can hide a review, and changing it does not bring it back', async () => {
  await bought('kyle', SHIRT);
  await save('kyle', 1, 'Something rude');
  const list = (query = '') => server.get(`/admin/reviews${query}`, tokens.olivia);
  const { id, name } = (await list()).body.items[0];
  assert.equal(name, 'Kyle Garrick');
  assert.equal((await server.post(`/admin/reviews/${id}/hide`, {}, tokens.kyle)).status, 403);
  assert.equal((await server.post(`/admin/reviews/${id}/hide`, {}, tokens.olivia)).status, 200);
  await save('kyle', 1, 'Something rude!');
  assert.deepEqual(await read('asha'), { rating: null, mine: null, items: [] });
  assert.equal((await read('kyle')).mine.hidden, true);
  assert.equal((await list()).body.items.length, 0);
  assert.equal((await list('?show=finished')).body.items.length, 1);
  assert.equal((await list('?search=RUDE!')).body.items.length, 1);
  await server.post(`/admin/reviews/${id}/show`, {}, tokens.olivia);
  assert.equal((await read('asha')).items.length, 1);
  assert.equal((await server.post(`/admin/reviews/${randomUUID()}/hide`, {}, tokens.olivia)).status, 404);
  assert.equal((await server.post(`/admin/reviews/${id}/delete`, {}, tokens.olivia)).status, 400);
});

test('short names', () => {
  assert.equal(shortName('Anuj'), 'Anuj');
  assert.equal(shortName(' Mary Ann de Vries '), 'Mary V.');
  assert.equal(shortName('Li 😀x'), 'Li 😀.');
});
