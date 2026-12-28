import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';
import { changeStaff, listStaff } from './staff.js';

const PASSWORD = 'S3cure!pass';
const KYLE = 'kyle@email.com';
const OLIVIA = 'olivia@email.com';
const SHIRT_M = 'SKELETON-PRINT-T-SHIRT-M'; // $17
const SHIRT_L = 'SKELETON-PRINT-T-SHIRT-L';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500)]);

let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
/** Kyle is a customer, Olivia works in the shop. */
let kyle: string;
let olivia: string;
let addressId: string;
const ids: Record<string, string> = {};

before(async () => {
  server = await startTestServer('admin');
  pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  for (const { id, sku } of (await server.db.query('SELECT id, sku FROM product_variants')).rows) ids[sku] = id;
  kyle = await register(KYLE, 'Kyle Garrick');
  olivia = await register(OLIVIA, 'Olivia Shop');
  await changeStaff(pool, 'add', OLIVIA);
  const address = {
    label: 'Home', recipient: 'Kyle 100% Garrick', phone: '+919876543210', street: '1 Main Road',
    city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India',
  };
  addressId = (await server.post('/addresses', address, kyle)).body.items[0].id;
});
after(async () => {
  await pool?.end();
  await server?.stop();
});
beforeEach(async () => {
  await server.db.query('DELETE FROM orders');
  await server.db.query('DELETE FROM carts');
  await server.db.query('DELETE FROM shop_history');
  await server.db.query('UPDATE product_variants SET stock_qty = 20');
  server.mailer.sent.length = 0;
});

async function register(email: string, fullName: string): Promise<string> {
  const { body } = await server.post('/auth/signup', { fullName, email, password: PASSWORD, termsAccepted: true });
  const code = server.lastCode(email);
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code })).body.accessToken;
}

async function buy(sku = SHIRT_M, quantity = 1) {
  await server.post('/cart/items', { variantId: ids[sku], quantity }, kyle);
  const { summary } = (await server.get('/cart', kyle)).body;
  const request = { orderKey: randomUUID(), addressId, paymentMethod: 'COD', expectedTotal: summary.total };
  const [order] = (await server.post('/orders', request, kyle)).body.items;
  return { number: order.number as string, itemId: order.items[0].id as string, total: summary.total.amount as number };
}
const orders = async (query = '') => (await server.get(`/admin/orders${query}`, olivia)).body;
const requests = async (query = '') => (await server.get(`/admin/requests${query}`, olivia)).body;
const moveOrder = (number: string, step: string) => server.post(`/admin/orders/${number}/step`, { step }, olivia);
const moveRequest = (number: string, step: string) => server.post(`/admin/requests/${number}/step`, { step }, olivia);
const deliver = async (number: string) => {
  for (const step of ['ready', 'out', 'delivered']) assert.equal((await moveOrder(number, step)).status, 200);
};
const history = async () => (await server.get('/admin/history', olivia)).body.items;
const stockOf = async (sku: string) =>
  (await server.db.query('SELECT stock_qty FROM product_variants WHERE sku = $1', [sku])).rows[0]?.stock_qty;

const products = async () => (await server.get('/admin/products', olivia)).body;
const productOf = async (slug: string) => (await products()).items.find((item: { slug: string }) => item.slug === slug);
/** What the page would send back for this product. */
const toDetails = ({ title, description, brand, price, originalPrice, colors, categories, trending, status, photos, sizes, updatedAt }: any) => ({
  title, description, brand, price, originalPrice, colors, categories, trending, status, updatedAt,
  photos: photos.map((photo: { name: string }) => photo.name),
  sizes: sizes.map(({ id, size, stock }: any) => ({ id, size, stock, stockWas: stock })),
});
const save = (id: string, details: unknown) => server.post(`/admin/products/${id}`, details, olivia, 'PUT');
const add = (details: unknown) => server.post('/admin/products', details, olivia);
const inApp = async (title: string) =>
  (await server.get('/products')).body.items.find((item: { title: string }) => item.title === title);
const upload = async (photo: Buffer, token = olivia) => {
  const response = await fetch(`${server.address}/admin/photos`, {
    method: 'POST', body: new Uint8Array(photo), headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${token}` },
  });
  return { status: response.status, body: await response.json() };
};
const newProduct = (changes = {}) => ({
  title: 'Linen shirt', description: 'Cool in summer.\nWash at 30.', brand: 'Own Brand', price: 2550, originalPrice: 3000,
  colors: ['white'], categories: ['shirts'], trending: false, status: 'ACTIVE', photos: ['bag-1.jpg'],
  sizes: [{ size: 'M', stock: 4 }, { size: 'L', stock: 0 }], ...changes,
});
const messages = (answer: { body: any }) => answer.body.error.details.fields.map((field: { message: string }) => field.message);

test('is closed for customers and for people who are not logged in, everywhere', async () => {
  const id = randomUUID();
  const doors: [string, string][] = [
    ['GET', '/admin/todo'], ['GET', '/admin/orders'], ['GET', '/admin/requests'], ['GET', '/admin/products'], ['GET', '/admin/history'],
    ['POST', '/admin/orders/SS-2612-1234567/step'], ['POST', '/admin/requests/SR-2612-1234567/step'],
    ['POST', '/admin/requests/SR-2612-1234567/reject'], ['POST', '/admin/products'], ['PUT', `/admin/products/${id}`], ['POST', '/admin/photos'],
  ];
  for (const [method, path] of doors) {
    const ask = async (token?: string) =>
      method === 'GET' ? await server.get(path, token) : await server.post(path, {}, token, method);
    assert.equal((await ask()).status, 401, path);
    const refused = await ask(kyle);
    assert.equal(refused.status, 403, path);
    assert.equal(refused.body.error.code, 'NOT_STAFF');
  }
});

test('staff are chosen with the command, and it works at once', async () => {
  assert.equal(await listStaff(pool), OLIVIA);
  await changeStaff(pool, 'add', 'KYLE@email.com');
  assert.equal((await server.get('/admin/todo', kyle)).status, 200);
  await changeStaff(pool, 'remove', KYLE);
  assert.equal((await server.get('/admin/todo', kyle)).status, 403);
  await assert.rejects(changeStaff(pool, 'add', 'nobody@email.com'), /no finished account/);
  await assert.rejects(changeStaff(pool, 'promote', KYLE), /Use add or remove/);

  await server.post('/auth/signup', { fullName: 'New', email: 'new@email.com', password: PASSWORD, termsAccepted: true });
  await assert.rejects(changeStaff(pool, 'add', 'new@email.com'), /no finished account/); // the code was never entered
  // Nobody can make themselves staff while signing up.
  await server.post('/auth/signup', { fullName: 'Sly', email: 'sly@email.com', password: PASSWORD, termsAccepted: true, isStaff: true, is_staff: true });
  assert.equal(await listStaff(pool), OLIVIA);
});

test('the page is served with strict rules', async () => {
  const response = await fetch(server.address.replace('/v1', '/admin/'));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy') ?? '', /script-src 'self'.*frame-ancestors 'none'/);
  assert.match(await response.text(), /Shopsmart shop/);
});

test('an order goes from new to delivered', async () => {
  const { number, total } = await buy(SHIRT_M, 2);
  assert.deepEqual((await server.get('/admin/todo', olivia)).body, { orders: 1, requests: 0 });
  const [order] = (await orders()).items;
  assert.equal(order.number, number);
  assert.equal(order.status, 'NEW');
  assert.equal(order.nextStep, 'ready');
  assert.equal(order.total.amount, total);
  assert.match(order.address, /1 Main Road, Pune/);
  assert.equal(order.items[0].quantity, 2);
  assert.equal(order.id, undefined);

  const skipped = await moveOrder(number, 'delivered');
  assert.equal(skipped.status, 409);
  assert.equal(skipped.body.error.code, 'STEP_NOT_POSSIBLE');
  await deliver(number);
  assert.equal((await moveOrder(number, 'delivered')).status, 409); // a colleague was faster
  assert.deepEqual((await orders()).items, []);
  assert.equal((await orders('?show=finished')).items[0].status, 'DELIVERED');

  const changes = await history();
  assert.deepEqual(changes.map((item: any) => [item.name, item.source, item.subject, item.change]), [
    ['Olivia Shop', 'PAGE', number, 'delivered'],
    ['Olivia Shop', 'PAGE', number, 'out for delivery'],
    ['Olivia Shop', 'PAGE', number, 'ready to deliver'],
  ]);
  await server.sendOrderEmails();
  assert.ok(server.mails(KYLE).length >= 1);
});

test('two colleagues at the same moment do a step once', async () => {
  const { number } = await buy();
  const answers = await Promise.all([1, 2, 3, 4].map(() => moveOrder(number, 'ready')));
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409, 409, 409]);
  assert.equal((await history()).length, 1);
});

test('a cancelled order is not something to do', async () => {
  const { number, itemId } = await buy();
  await server.post(`/orders/items/${itemId}/cancel`, { reason: 'MISTAKE' }, kyle);
  assert.deepEqual((await orders()).items, []);
  const [order] = (await orders('?show=finished')).items;
  assert.equal(order.status, 'CANCELLED');
  assert.equal(order.nextStep, null);
  assert.equal((await moveOrder(number, 'ready')).status, 409);
});

test('finds orders by number, name and phone', async () => {
  const { number } = await buy();
  await deliver(number);
  const find = async (text: string) => (await orders(`?search=${encodeURIComponent(text)}`)).items.length;
  for (const text of [number, number.slice(-7), 'garrick', '98765', '100%']) assert.equal(await find(text), 1, text);
  for (const text of ['Olivia', '_', 'x%k', "'; DROP TABLE orders; --"]) assert.equal(await find(text), 0, text);
  for (const query of ['?show=all', '?page=0', '?page=x', '?search=a&search=b', '?search=%00']) {
    assert.equal((await server.get(`/admin/orders${query}`, olivia)).status, 400, query);
  }
  assert.equal((await moveOrder('SS-2612-0000000', 'ready')).status, 404);
  assert.equal((await moveOrder('nonsense', 'ready')).status, 400);
  assert.equal((await moveOrder(number, 'constructor')).status, 400);
});

test('shows 50 orders at a time', async () => {
  await buy();
  await server.db.query(
    `INSERT INTO orders (id, number, order_key, payment_method, currency, shipping_minor, city, state, country, arrives_at, placed_at)
     SELECT gen_random_uuid(), 'X' || n, gen_random_uuid(), 'COD', 'USD', 0, 'Pune', 'MH', 'India', now(), now() - interval '1 day'
     FROM generate_series(1, 51) n`,
  );
  const first = await orders('?show=finished');
  const second = await orders('?show=finished&page=2');
  assert.deepEqual([first.items.length, first.more, second.items.length, second.more], [50, true, 1, false]);
});

test('a return and an exchange', async () => {
  const back = await buy();
  await deliver(back.number);
  await server.post(`/orders/items/${back.itemId}/return`, { reason: 'DOES_NOT_FIT' }, kyle);
  const swap = await buy();
  await deliver(swap.number);
  await server.post(`/orders/items/${swap.itemId}/exchange`, { variantId: ids[SHIRT_L] }, kyle);

  assert.equal((await server.get('/admin/todo', olivia)).body.requests, 2);
  const [first, second] = (await requests()).items;
  assert.deepEqual([first.type, first.status, first.nextStep, first.canReject], ['RETURN', 'NEW', 'pickup', true]);
  assert.equal(first.refund.amount, 1700 - 500 + 136);
  assert.deepEqual([second.type, second.newSize, second.refund], ['EXCHANGE', 'L', null]);

  const wrong = await moveRequest(first.number, 'sent');
  assert.equal(wrong.status, 422);
  for (const { number } of [first, second]) for (const step of ['pickup', 'received']) await moveRequest(number, step);
  const ready = (await requests()).items;
  assert.deepEqual(ready.map((item: any) => item.nextStep), ['refunded', 'sent']);
  assert.equal((await moveRequest(first.number, 'refunded')).status, 200);
  assert.equal((await moveRequest(second.number, 'sent')).status, 200);
  const [sent] = (await requests()).items;
  assert.deepEqual([sent.status, sent.nextStep, sent.canReject], ['SENT', 'delivered', false]);
  await moveRequest(second.number, 'delivered');
  assert.deepEqual((await requests()).items, []);
  assert.equal((await requests('?show=finished')).items.length, 2);
  assert.equal((await requests(`?search=${swap.number}`)).items[0].number, second.number);
  assert.deepEqual([await stockOf(SHIRT_M), await stockOf(SHIRT_L)], [20, 19]);
});

test('rejecting needs a reason, and it is in the history', async () => {
  const { number, itemId } = await buy();
  await deliver(number);
  await server.post(`/orders/items/${itemId}/return`, { reason: 'CHANGED_MIND' }, kyle);
  const [request] = (await requests()).items;
  const reject = (reason: unknown) => server.post(`/admin/requests/${request.number}/reject`, { reason }, olivia);
  for (const reason of ['', '   ', undefined, 5, 'x'.repeat(201)]) assert.equal((await reject(reason)).status, 400);
  assert.equal((await reject(' It was worn ')).status, 200);
  assert.equal((await requests('?show=finished')).items[0].rejectReason, 'It was worn');
  assert.equal((await history())[0].change, 'rejected: It was worn');
});

test('a new product appears in the app', async () => {
  const photo = await upload(JPEG);
  assert.equal(photo.status, 201);
  const shown = await fetch(server.address + photo.body.path);
  assert.equal(shown.headers.get('content-type'), 'image/jpeg');
  assert.equal((await shown.arrayBuffer()).byteLength, JPEG.length);

  const added = await add(newProduct({ title: 'Café shirt', photos: [photo.body.name, 'bag-2.jpg'], trending: true }));
  assert.equal(added.status, 201);
  const product = await inApp('Café shirt');
  assert.equal(product.slug, 'cafe-shirt');
  assert.deepEqual([product.price.amount, product.originalPrice.amount, product.discountPercent], [2550, 3000, 15]);
  assert.deepEqual(product.photos, [photo.body.path, '/photos/bag-2.jpg']);
  assert.deepEqual(product.variants.map((size: any) => [size.size, size.inStock]), [['M', true], ['L', false]]);
  assert.deepEqual(product.categories.sort(), ['mens', 'shirts']);
  assert.ok(product.trendingRank > 0);
  assert.equal(await stockOf('CAFE-SHIRT-M'), 4);

  // The same title again gets its own address, and the same brand is not made twice.
  assert.equal((await add(newProduct({ title: 'Café shirt', brand: 'own brand', status: 'DRAFT' }))).status, 201);
  const { brands, items } = await products();
  assert.equal(brands.filter((name: string) => /own brand/i.test(name)).length, 1);
  assert.equal(new Set(items.map((item: any) => item.slug)).size, items.length);
  // A name in another alphabet works too.
  assert.equal((await add(newProduct({ title: 'कुर्ता', brand: 'खादी', sizes: [{ size: null, stock: 1 }] }))).status, 201);
  assert.ok(await inApp('कुर्ता'));
});

test('drafts and archived products are not in the app', async () => {
  const { id } = (await add(newProduct({ title: 'Secret', status: 'DRAFT', photos: [], categories: [] }))).body;
  assert.equal(await inApp('Secret'), undefined);
  const draft = (await products()).items.find((item: any) => item.id === id);
  const refused = await save(id, { ...toDetails(draft), status: 'ACTIVE' });
  assert.deepEqual(messages(refused), ['Add a photo before you put it for sale', 'Choose a category before you put it for sale']);
  assert.equal((await save(id, { ...toDetails(draft), status: 'ACTIVE', photos: ['bag-1.jpg'], categories: ['shirts'] })).status, 200);
  assert.ok(await inApp('Secret'));
});

test('changing a product changes what is asked for and nothing else', async () => {
  const before = await productOf('skeleton-print-t-shirt');
  assert.equal((await save(before.id, toDetails(before))).status, 200);
  assert.deepEqual(await history(), []); // nothing was changed
  const same = await productOf('skeleton-print-t-shirt');
  assert.deepEqual({ ...same, updatedAt: 0 }, { ...before, updatedAt: 0 });

  const details = toDetails(same);
  details.price = 1500;
  details.sizes.find((size: any) => size.size === 'M').stock = 7;
  assert.equal((await save(same.id, details)).status, 200);
  assert.equal(await stockOf(SHIRT_M), 7);
  assert.equal(await stockOf(SHIRT_L), 20);
  assert.equal((await inApp(before.title)).price.amount, 1500);
  const [change] = await history();
  assert.equal(change.change, 'price $17 → $15; stock M 20 → 7');

  // The old version of the page is out of date now.
  const late = await save(same.id, details);
  assert.equal(late.status, 409);
  assert.equal(late.body.error.code, 'PRODUCT_CHANGED');
  await save(before.id, toDetails({ ...(await productOf(before.slug)), price: before.price }));
});

test('something sold while the page was open is not forgotten', async () => {
  const product = await productOf('skeleton-print-t-shirt');
  await buy(SHIRT_M, 3);
  // Only the description changes: the stock stays what it really is.
  assert.equal((await save(product.id, { ...toDetails(product), description: 'New words' })).status, 200);
  assert.equal(await stockOf(SHIRT_M), 17);

  const fresh = await productOf('skeleton-print-t-shirt');
  await buy(SHIRT_M, 1);
  const details = toDetails(fresh);
  details.sizes.find((size: any) => size.size === 'M').stock = 30;
  const refused = await save(fresh.id, { ...details, title: 'Not saved' });
  assert.equal(refused.body.error.code, 'STOCK_CHANGED');
  assert.match(refused.body.error.message, /size M changed to 16/);
  assert.equal(await stockOf(SHIRT_M), 16);
  assert.equal((await productOf('skeleton-print-t-shirt')).title, fresh.title); // nothing is half saved
});

test('buying and changing at the same moment never loses stock', async () => {
  const product = await productOf('skeleton-print-t-shirt');
  const [saved] = await Promise.all([save(product.id, { ...toDetails(product), description: 'Busy' }), buy(SHIRT_M, 2)]);
  assert.equal(saved.status, 200);
  assert.equal(await stockOf(SHIRT_M), 18);
});

test('sizes can be added, and removed until they are ordered', async () => {
  const { id } = (await add(newProduct({ title: 'Sizes' }))).body;
  const read = async () => (await products()).items.find((item: any) => item.id === id);
  let details = toDetails(await read());
  details.sizes = [details.sizes[0], { size: 'UK 8/10', stock: 2 }];
  assert.equal((await save(id, details)).status, 200);
  const product = await read();
  assert.deepEqual(product.sizes.map((size: any) => [size.size, size.sku]), [['M', 'SIZES-M'], ['UK 8/10', 'SIZES-UK-8-10']]);

  ids['SIZES-M'] = product.sizes[0].id;
  await buy('SIZES-M');
  details = toDetails(await read());
  const refused = await save(id, { ...details, sizes: [details.sizes[1]] });
  assert.equal(refused.body.error.code, 'SIZE_WAS_ORDERED');
  assert.equal((await read()).sizes.length, 2);
  // Not a size of this product, or one with another name.
  assert.equal((await save(id, { ...details, sizes: [...details.sizes, { id: ids[SHIRT_M], size: 'XL', stock: 1, stockWas: 1 }] })).status, 400);
  assert.equal((await save(id, { ...details, sizes: [{ ...details.sizes[0], size: 'S' }, details.sizes[1]] })).status, 400);
});

test('refuses details that are not right', async () => {
  const wrong: Record<string, object> = {
    'no title': { title: ' ' }, 'two lines': { title: 'a\nb' }, 'free': { price: 0 }, 'half a cent': { price: 10.5 },
    'old price lower': { originalPrice: 100 }, 'unknown colour': { colors: ['gold'] }, 'unknown category': { categories: ['nope'] },
    'photo that is not there': { photos: ['nope.jpg'] }, 'photo outside the folder': { photos: ['../../.env'] },
    'no sizes': { sizes: [] }, 'size twice': { sizes: [{ size: 'M', stock: 1 }, { size: 'm', stock: 1 }] },
    'size missing': { sizes: [{ size: null, stock: 1 }, { size: 'M', stock: 1 }] }, 'less than nothing': { sizes: [{ size: 'M', stock: -1 }] },
    'invisible characters': { description: 'a\u0000b' }, 'unknown status': { status: 'GONE' },
  };
  const count = (await products()).items.length;
  for (const [name, changes] of Object.entries(wrong)) assert.equal((await add(newProduct(changes))).status, 400, name);
  assert.equal((await products()).items.length, count);
  assert.equal((await save(randomUUID(), { ...newProduct(), updatedAt: new Date().toISOString() })).status, 404);
  assert.equal((await save('nonsense', newProduct())).status, 400);
});

test('only takes photos, and not too big', async () => {
  assert.equal((await upload(Buffer.from('<script>alert(1)</script>'))).body.error.code, 'NOT_A_PHOTO');
  assert.equal((await upload(Buffer.alloc(0))).status, 422);
  // The connection may already be closed while such a big file is still being sent.
  const big = await upload(Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)])).catch(() => undefined);
  assert.ok(!big || big.status === 413);
});

test('the history stays when someone deletes their account, without their name', async () => {
  const token = await register('temp@email.com', 'Temp Worker');
  await changeStaff(pool, 'add', 'temp@email.com');
  const { number } = await buy();
  await server.post(`/admin/orders/${number}/step`, { step: 'ready' }, token);
  await server.post('/me', { password: PASSWORD }, token, 'DELETE');
  const [change] = await history();
  assert.deepEqual([change.name, change.source, change.subject], [null, 'PAGE', number]);
});
