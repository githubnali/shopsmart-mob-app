import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('account');
});
after(() => server?.stop());

const PASSWORD = 'S3cure!pass';
const logIn = (identifier: string) => server.post('/auth/login', { identifier, password: PASSWORD });
const remove = (accessToken: string | undefined, body: object = { password: PASSWORD }) =>
  server.post('/me', body, accessToken, 'DELETE');

async function register(email: string) {
  const details = { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true };
  const { body } = await server.post('/auth/signup', details);
  const code = server.lastCode(email);
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code })).body;
}

test('deletes the person and everything that belongs to them, but nobody else', async () => {
  const phone = await register('kyle@email.com');
  const tablet = (await logIn('kyle@email.com')).body;
  const other = await register('other@email.com');
  await server.post('/auth/token/refresh', { refreshToken: tablet.refreshToken });
  const forgot = await server.post('/auth/password/forgot', { identifier: 'kyle@email.com' });
  await server.post('/auth/otp/verify', { challengeId: forgot.body.challengeId, code: server.lastCode('kyle@email.com') });

  await server.db.query('INSERT INTO carts (user_id) VALUES ($1)', [phone.user.id]);
  const address = { label: 'Home', recipient: 'Kyle Garrick', phone: '+919876543210', street: '1 Main Road' };
  const area = { city: 'Pune', state: 'Maharashtra', postalCode: '411001', country: 'India' };
  assert.equal((await server.post('/addresses', { ...address, ...area }, phone.accessToken)).status, 201);
  await server.db.query(
    `INSERT INTO orders (id, number, user_id, order_key, payment_method, currency, shipping_minor, arrives_at,
                         ready_at, out_for_delivery_at, delivered_at,
                         label, recipient, phone, street, postal_code, city, state, country)
     VALUES (gen_random_uuid(), 'SS-1', $1, gen_random_uuid(), 'COD', 'USD', 0, now(), now(), now(), now(),
             'Home', 'Kyle Garrick', '+919876543210', '1 Main Road', '411001', 'Pune', 'Maharashtra', 'India')`,
    [phone.user.id],
  );

  for (const [path, number] of [['/me/phone', '+919876543210'], ['/me/recovery-phones', '+919876500000']]) {
    const { body } = await server.post(path, { phone: number, name: 'Roach', password: PASSWORD }, phone.accessToken);
    const code = server.lastCode(number);
    assert.equal((await server.post('/me/confirm', { challengeId: body.challengeId, code }, phone.accessToken)).status, 200);
  }

  assert.equal((await remove(phone.accessToken, { password: PASSWORD, reason: 'PRIVACY' })).status, 204);

  // Looks in every table, so a table added later is checked too.
  const { rows: tables } = await server.db.query(
    'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema()',
  );
  assert.ok(tables.length >= 6);
  for (const { name } of tables) {
    const { rows } = await server.db.query(`SELECT * FROM ${name}`);
    const text = JSON.stringify(rows);
    for (const secret of [phone.user.id, 'kyle@email.com', '+919876543210', '+919876500000', '1 Main Road']) {
      assert.ok(!text.includes(secret), `${name} still knows ${secret}`);
    }
  }
  assert.equal((await server.db.query('SELECT 1 FROM orders')).rowCount, 1); // the order itself is kept
  for (const { accessToken, refreshToken } of [phone, tablet]) {
    assert.equal((await server.get('/me', accessToken)).status, 401);
    assert.equal((await server.post('/auth/token/refresh', { refreshToken })).status, 401);
  }
  assert.equal((await logIn('kyle@email.com')).body.error.code, 'INVALID_CREDENTIALS');
  assert.equal((await server.get('/me', other.accessToken)).status, 200);
  assert.match(server.mails('kyle@email.com').at(-1)?.subject ?? '', /account was deleted/);
  assert.equal((await server.db.query('SELECT reason FROM account_deletions')).rows[0].reason, 'PRIVACY');
});

test('the same email can sign up again, as a new person', async () => {
  const first = await register('again@email.com');
  await remove(first.accessToken);
  const second = await register('again@email.com');
  assert.notEqual(second.user.id, first.user.id);
  assert.equal((await server.get('/me', first.accessToken)).status, 401);
});

test('a wrong password deletes nothing, and 5 of them lock the account', async () => {
  const { accessToken } = await register('wrong@email.com');
  for (let i = 0; i < 4; i++) {
    const { status, body } = await remove(accessToken, { password: 'Wrong1234' });
    assert.equal(status, 401);
    assert.equal(body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(body.error.message, 'Incorrect password. Please try again.');
  }
  assert.equal((await remove(accessToken, { password: 'Wrong1234' })).body.error.code, 'ACCOUNT_LOCKED');
  assert.equal((await remove(accessToken)).status, 403);
  assert.equal((await server.get('/me', accessToken)).status, 200);
});

test('wrong requests are refused', async () => {
  const { accessToken } = await register('safe@email.com');
  assert.equal((await remove(undefined)).status, 401);
  assert.equal((await remove(accessToken, {})).status, 400);
  assert.equal((await remove(accessToken, { password: PASSWORD, reason: 'my name is Kyle' })).status, 400);
  assert.equal((await server.get('/me', accessToken)).status, 200);
});

test('tapping twice deletes once', async () => {
  const { accessToken } = await register('twice@email.com');
  const answers = await Promise.all([remove(accessToken), remove(accessToken)]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [204, 401]);
});
