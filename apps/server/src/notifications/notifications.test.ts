import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { changeStaff } from '../admin/staff.js';
import { addSamples } from '../catalog/add-samples.js';
import { moveOrder } from '../orders/shop.js';
import { startTestServer } from '../testing/test-server.js';

const PASSWORD = 'S3cure!pass';
const SHIRT = 'skeleton-print-t-shirt';
let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
let kyle: string;
let olivia: string;

before(async () => {
  server = await startTestServer('notifications');
  pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  kyle = await register('kyle@email.com');
  olivia = await register('olivia@email.com');
  await changeStaff(pool, 'add', 'olivia@email.com');
});
after(async () => {
  await pool?.end();
  await server?.stop();
});
beforeEach(async () => {
  for (const table of ['notifications', 'muted_notifications', 'wishlist_items', 'orders']) await server.db.query(`DELETE FROM ${table}`);
});

async function register(email: string): Promise<string> {
  const { body } = await server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true });
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) })).body.accessToken;
}
const inbox = async (token = kyle) => (await server.get('/notifications', token)).body;
const titles = async (token = kyle) => (await inbox(token)).items.map((item: { title: string }) => item.title);
const send = (message: object, token = olivia) => server.post('/admin/messages', message, token);
const sale = { category: 'SHOPPING', title: 'Summer sale', text: 'Everything is cheaper.', link: { kind: 'OFFERS' } };

test('needs a login, and starts with a welcome', async () => {
  assert.equal((await server.get('/notifications')).status, 401);
  const token = await register('new@email.com');
  const { items, choices } = await inbox(token);
  assert.deepEqual([items[0].title, items[0].read, items[0].link], ['Save $5 on your first order', false, { kind: 'OFFERS', id: null }]);
  assert.equal(Object.values(choices).filter(Boolean).length, 6);
});

test('tells about every step of an order', async () => {
  const address = {
    label: 'Home', recipient: 'Asha Rao', phone: '+919876543210', street: '1 Main Road',
    city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India',
  };
  const addressId = (await server.post('/addresses', address, kyle)).body.items[0].id;
  const { rows } = await server.db.query(`SELECT id FROM product_variants WHERE sku = 'SKELETON-PRINT-T-SHIRT-M'`);
  await server.post('/cart/items', { variantId: rows[0].id, quantity: 1 }, kyle);
  const { summary } = (await server.get('/cart', kyle)).body;
  const [order] = (
    await server.post('/orders', { orderKey: randomUUID(), addressId, paymentMethod: 'COD', expectedTotal: summary.total }, kyle)
  ).body.items;
  for (const step of ['ready', 'out', 'delivered']) await moveOrder(pool, order.number, step);
  await server.post(`/orders/items/${order.items[0].id}/return`, { reason: 'FAULTY' }, kyle);
  assert.deepEqual(await titles(), ['We got your return request', 'Delivered', 'Out for delivery', 'Your order is packed', 'Order placed']);
  const { items } = await inbox();
  assert.deepEqual(items[0].link, { kind: 'REQUEST', id: order.items[0].id });
  assert.deepEqual(items[4].link, { kind: 'ORDER', id: order.items[0].id });
  assert.deepEqual(await titles(olivia), []);
});

test('tells about logins and changes to the account', async () => {
  await server.post('/auth/login', { identifier: 'kyle@email.com', password: PASSWORD, device: { id: 'x', name: 'iPhone 15' } });
  await server.post('/auth/login', { identifier: 'kyle@email.com', password: 'wrong' });
  const { items } = await inbox();
  assert.equal(items.length, 1);
  assert.match(items[0].text, /on "iPhone 15"/);
  const { body } = await server.post('/me/phone', { password: PASSWORD, phone: '+919876543210' }, kyle);
  await server.post('/me/confirm', { challengeId: body.challengeId, code: server.lastCode('+919876543210') }, kyle);
  assert.equal((await titles())[0], 'Your account was changed');
});

test('marks messages as read, but only your own', async () => {
  await send(sale);
  await send({ ...sale, title: 'Second' });
  const [first] = (await inbox()).items;
  await server.post('/notifications/read', { ids: [first.id] }, olivia);
  assert.equal((await inbox()).items[0].read, false);
  const { body } = await server.post('/notifications/read', { ids: [first.id] }, kyle);
  assert.deepEqual(body.items.map((item: { read: boolean }) => item.read), [true, false]);
  await server.post('/notifications/read', { all: true }, kyle);
  assert.ok((await inbox()).items.every((item: { read: boolean }) => item.read));
  for (const bad of [{}, { ids: [] }, { ids: ['x'] }, { all: false }]) assert.equal((await server.post('/notifications/read', bad, kyle)).status, 400);
});

test('a kind that is switched off stays away', async () => {
  const choose = (category: string, on: unknown) => server.post(`/notifications/choices/${category}`, { on }, kyle, 'PUT');
  assert.equal((await choose('SHOPPING', false)).body.choices.SHOPPING, false);
  await choose('SHOPPING', false);
  assert.equal((await send(sale)).body.message, 'Sent to 2 people.'); // Olivia and "new"
  assert.deepEqual(await titles(), []);
  assert.equal((await choose('SHOPPING', true)).body.choices.SHOPPING, true);
  await send(sale);
  assert.deepEqual(await titles(), ['Summer sale']);
  assert.equal((await choose('NOTHING', true)).status, 400);
  assert.equal((await choose('SHOPPING', 'yes')).status, 400);
});

test('tells people with a heart when it is cheaper or back in stock', async () => {
  await server.post(`/wishlist/${SHIRT}`, {}, kyle, 'PUT');
  const change = async (changes: object, stock?: number) => {
    const product = (await server.get('/admin/products', olivia)).body.items.find((item: { slug: string }) => item.slug === SHIRT);
    const { photos, sizes, id, slug: _, ...rest } = product;
    const details = {
      ...rest, ...changes,
      photos: photos.map((photo: { name: string }) => photo.name),
      sizes: sizes.map((size: { id: string; size: string; stock: number }) => ({ id: size.id, size: size.size, stock: stock ?? size.stock, stockWas: size.stock })),
    };
    assert.equal((await server.post(`/admin/products/${id}`, details, olivia, 'PUT')).status, 200);
  };
  await change({ price: 1600 });
  assert.match((await inbox()).items[0].text, /now \$16 instead of \$17/);
  await change({ price: 1650 }); // dearer: no message
  await change({}, 0);
  await change({}, 5);
  assert.deepEqual(await titles(), ['Back in stock', 'Now cheaper']);
  assert.deepEqual(await titles(olivia), []);
});

test('only the shop can send messages, with a page that exists', async () => {
  assert.equal((await send(sale, kyle)).status, 403);
  for (const bad of [{ category: 'ACCOUNT_ALERTS' }, { title: '' }, { text: 'x'.repeat(201) }, { link: { kind: 'ORDER', id: 'x' } }]) {
    assert.equal((await send({ ...sale, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await send({ ...sale, link: { kind: 'PRODUCT', id: 'not-there' } })).body.error.code, 'LINK_NOT_FOUND');
  assert.equal((await send({ ...sale, link: { kind: 'PRODUCT', id: SHIRT } })).status, 200);
  assert.equal((await send({ ...sale, link: null })).status, 200);
  assert.equal((await inbox()).items[0].link, null);
});
