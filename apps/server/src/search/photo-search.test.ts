import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

import { Pool } from 'pg';
import sharp from 'sharp';

import { SAMPLE_PHOTOS } from '../admin/photos.js';
import { addSamples } from '../catalog/add-samples.js';
import { startTestServer } from '../testing/test-server.js';
import { Eye, ModelEye, openPhoto, sameLength } from './eye.js';

/** Fast, for the tests: only looks at the colours in a few places. */
class SimpleEye extends Eye {
  readonly model = 'simple';
  readonly alike = 0.97;
  isReady = true;
  looked = 0;
  ready() {
    return this.isReady;
  }
  async look(photo: Buffer) {
    this.looked++;
    const pixels = await openPhoto(photo).resize(8, 8, { fit: 'fill' }).raw().toBuffer();
    return sameLength([...pixels].map((value) => value - 128));
  }
}

const eye = new SimpleEye();
let server: Awaited<ReturnType<typeof startTestServer>>;
let token: string;
before(async () => {
  server = await startTestServer('photosearch', undefined, eye);
  const pool = new Pool({ connectionString: server.databaseUrl });
  await addSamples(pool);
  await pool.end();
  const email = 'kyle@email.com';
  const { body } = await server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: 'S3cure!pass', termsAccepted: true });
  token = (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) })).body.accessToken;
});
after(() => server?.stop());

const photo = (name: string) => readFile(join(SAMPLE_PHOTOS, name));
const send = async (jpeg: Buffer, login: string | undefined = token) => {
  const response = await fetch(`${server.address}/search/photo`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', ...(login && { Authorization: `Bearer ${login}` }) },
    body: jpeg.toString('base64'),
  });
  return { status: response.status, body: await response.json() };
};
const slugsOf = async (name: string) =>
  (await server.db.query('SELECT slug FROM products p JOIN product_photos f ON f.product_id = p.id WHERE file_name = $1', [name])).rows.map(
    ({ slug }) => slug,
  );

test('needs a login', async () => {
  assert.equal((await send(await photo('bag-1.jpg'), '')).status, 401);
});

test('finds the product in the photo first, also when it is smaller and darker', async () => {
  const changed = await sharp(await photo('bag-2.jpg')).resize(300).modulate({ brightness: 0.95 }).jpeg({ quality: 60 }).toBuffer();
  const { status, body } = await send(changed);
  assert.equal(status, 200);
  assert.ok((await slugsOf('bag-2.jpg')).includes(body.items[0]));
  assert.equal(new Set(body.items).size, body.items.length);
});

test('looks at each product photo only once, and leaves out what is not for sale', async () => {
  const jpeg = await photo('coat-1.jpg');
  await send(jpeg);
  const before = eye.looked;
  const [slug] = (await send(jpeg)).body.items;
  assert.equal(eye.looked, before + 1);
  await server.db.query(`UPDATE products SET status = 'ARCHIVED' WHERE slug = $1`, [slug]);
  assert.ok(!(await send(jpeg)).body.items.includes(slug));
});

test('refuses what is not a photo, or too big', async () => {
  for (const wrong of [Buffer.from('hello'), Buffer.alloc(0), Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])]) {
    assert.equal((await send(wrong)).status, 422);
  }
  assert.equal((await send(Buffer.alloc(4 * 1024 * 1024, 0xff))).status, 413);
  const huge = await sharp({ create: { width: 8000, height: 8000, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  assert.equal((await send(huge)).status, 422);
  assert.equal((await send(await photo('bag-1.jpg'))).status, 200);
});

test('says so when too many people search, or without the model', async () => {
  const jpeg = await photo('bag-1.jpg');
  const answers = await Promise.all(Array.from({ length: 40 }, () => send(jpeg)));
  assert.ok(answers.every(({ status }) => status === 200 || status === 503));
  assert.ok(answers.some(({ status }) => status === 200));
  eye.isReady = false;
  assert.equal((await send(jpeg)).body.error.code, 'PHOTO_SEARCH_NOT_READY');
  eye.isReady = true;
});

test('the real model sees that two bags are alike', { skip: !new ModelEye().ready() && 'npm run photos:model' }, async () => {
  const real = new ModelEye();
  const alike = (a: number[], b: number[]) => a.reduce((sum, number, index) => sum + number * b[index]!, 0);
  const [bag, otherBag, headphones] = [await real.look(await photo('bag-1.jpg')), await real.look(await photo('bag-3.jpg')), await real.look(await photo('headphones-1.jpg'))];
  assert.ok(alike(bag, otherBag) > real.alike);
  assert.ok(alike(bag, headphones) < real.alike);
});
