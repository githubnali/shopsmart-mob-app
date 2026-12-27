import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { Pool } from 'pg';

import { startTestServer } from '../testing/test-server.js';
import { addSamples } from './add-samples.js';
import { sampleProducts } from './sample-products.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
let pool: Pool;
before(async () => {
  server = await startTestServer('catalog');
  pool = new Pool({ connectionString: server.databaseUrl });
});
after(async () => {
  await pool?.end();
  await server?.stop();
});
beforeEach(async () => {
  await server.db.query('TRUNCATE products, categories, brands CASCADE');
  await addSamples(pool);
});

const products = async () => (await server.get('/products')).body.items;
const find = async (slug: string) => (await products()).find((item: { slug: string }) => item.slug === slug);

test('an empty shop gives empty lists', async () => {
  await server.db.query('TRUNCATE products, categories, brands CASCADE');
  assert.deepEqual(await server.get('/products'), { status: 200, body: { items: [] } });
  assert.deepEqual(await server.get('/categories'), { status: 200, body: { items: [] } });
});

test('gives the categories in their groups, in order', async () => {
  const { status, body } = await server.get('/categories'); // without a login
  assert.equal(status, 200);
  assert.deepEqual(
    body.items.map((group: { slug: string }) => group.slug),
    ['womens', 'mens', 'kids', 'beauty', 'festive', 'accessories'],
  );
  assert.deepEqual(body.items[1].items[0], { slug: 'shirts', name: 'Shirt', title: 'Shirt' });
  assert.deepEqual(body.items[2], { slug: 'kids', name: 'Kids', title: 'Kidswear', items: [] });
});

test('gives everything the app needs to show a product', async () => {
  const all = await products();
  assert.deepEqual(
    all.map((item: { slug: string }) => item.slug),
    sampleProducts.map((item) => item.slug),
  );

  const { id, variants, ...shirt } = all[0];
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(shirt, {
    slug: 'fashion-style-plain-t-shirt',
    title: 'Fashion style plain T-shirt',
    description: 'Keep it cool this season with this soft, plain cotton T-shirt.',
    brand: { slug: 'menswire', name: 'Menswire' },
    price: { amount: 2400, currency: 'USD' },
    originalPrice: { amount: 3000, currency: 'USD' },
    discountPercent: 20,
    colors: ['white'],
    trendingRank: null,
    categories: ['mens', 't-shirts'],
    photos: ['/photos/tshirt-1.jpg'],
    inStock: true,
  });
  assert.deepEqual(
    variants.map((item: { size: string; inStock: boolean }) => [item.size, item.inStock]),
    [['S', true], ['M', true], ['L', true], ['XL', true], ['XXL', true], ['3XL', false]],
  );
});

test('never says how many are left', async () => {
  await server.db.query('UPDATE product_variants SET stock_qty = 98765');
  assert.ok(!JSON.stringify(await products()).includes('98765'));
});

test('something is sold out when every size is', async () => {
  assert.equal((await find('blue-tote-bag')).inStock, false);
  assert.deepEqual((await find('groove-x53')).variants.length, 1);

  await server.db.query(
    `UPDATE product_variants SET stock_qty = 0 WHERE product_id = (SELECT id FROM products WHERE slug = 'groove-x53')`,
  );
  assert.equal((await find('groove-x53')).inStock, false);
});

test('shows only products that are for sale', async () => {
  await server.db.query(`UPDATE products SET status = 'DRAFT' WHERE slug = 'groove-x53'`);
  await server.db.query(`UPDATE products SET status = 'ARCHIVED' WHERE slug = 'syntax-141'`);
  assert.equal((await products()).length, sampleProducts.length - 2);
  assert.equal(await find('groove-x53'), undefined);
});

test('the discount is never rounded up', async () => {
  await server.db.query(
    `UPDATE products SET price_minor = 5001, original_price_minor = 10000 WHERE slug = 'groove-x53'`,
  );
  assert.equal((await find('groove-x53')).discountPercent, 49);
  assert.equal((await find('classic-blue-shirt')).discountPercent, 0);
});

test('adding the samples again changes nothing', async () => {
  await server.db.query(`UPDATE products SET price_minor = 999 WHERE slug = 'groove-x53'`);
  const earlier = await products();
  assert.equal(await addSamples(pool), 0);
  assert.deepEqual(await products(), earlier);
});

test('the database refuses stock and prices that cannot be right', async () => {
  await assert.rejects(server.db.query('UPDATE product_variants SET stock_qty = -1'), /check constraint/);
  await assert.rejects(server.db.query('UPDATE products SET price_minor = 0'), /check constraint/);
  await assert.rejects(server.db.query('UPDATE products SET original_price_minor = 1'), /check constraint/);
});

test('every product has a photo that opens, and nothing else can be opened there', async () => {
  for (const { photos } of await products()) {
    assert.equal(photos.length, 1);
    const response = await fetch(server.address + photos[0]);
    assert.equal(response.status, 200, photos[0]);
    assert.equal(response.headers.get('content-type'), 'image/jpeg');
    await response.arrayBuffer();
  }
  for (const path of ['/photos/', '/photos/missing.jpg', '/photos/..%2f.env', '/photos/%2e%2e%2fpackage.json']) {
    const { status, body } = await server.get(path);
    assert.ok(status >= 400 && status < 500, `${path} gave ${status}`);
    assert.ok(body.error.code, path);
  }
});
