import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { verify } from '@node-rs/argon2';

import { migrate } from '../database/migrate.js';
import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('signup');
});
after(() => server?.stop());

const kyle = { fullName: 'Kyle Garrick', email: 'kyle@email.com', password: 'S3cure!pass', termsAccepted: true };

const send = (body: unknown) => server.post('/auth/signup', body);
const find = async (email: string) => (await server.db.query('SELECT * FROM users WHERE email = $1', [email])).rows;

test('saves a new person with a scrambled password', async () => {
  const { status, body } = await send({ ...kyle, fullName: '  Kyle Garrick ', status: 'ACTIVE' });
  assert.equal(status, 201);
  assert.equal(body.maskedDestination, 'ky**@email.com');

  const [user] = await find('kyle@email.com');
  assert.equal(user.full_name, 'Kyle Garrick');
  assert.equal(user.status, 'PENDING_VERIFICATION');
  assert.match(user.password_hash, /^\$argon2id\$/);
  assert.ok(await verify(user.password_hash, kyle.password));
});

test('an unproven email may sign up again, and stays one account', async () => {
  const { status } = await send({ ...kyle, email: 'KYLE@Email.com', password: 'Another1pass' });
  assert.equal(status, 201);
  const users = await find('kyle@email.com');
  assert.equal(users.length, 1);
  assert.ok(await verify(users[0].password_hash, 'Another1pass'));
});

test('a proven email is refused, and the account is left alone', async () => {
  await server.db.query("UPDATE users SET status = 'ACTIVE' WHERE email = 'kyle@email.com'");
  const [old] = await find('kyle@email.com');
  const { status, body } = await send({ ...kyle, email: 'Kyle@email.com' });
  assert.equal(status, 409);
  assert.equal(body.error.code, 'EMAIL_TAKEN');
  assert.deepEqual(await find('kyle@email.com'), [old]);
});

test('ten sign-ups at the same moment make one account, and send at most 5 codes', async () => {
  const answers = await Promise.all(Array.from({ length: 10 }, () => send({ ...kyle, email: 'busy@email.com' })));
  assert.equal(answers.filter(({ status }) => status === 201).length, 5);
  assert.equal(answers.filter(({ status }) => status === 429).length, 5);
  assert.equal((await find('busy@email.com')).length, 1);
});

test('wrong details are refused, naming the field', async () => {
  const wrong: [string, object][] = [
    ['fullName', { fullName: ' K ' }],
    ['fullName', { fullName: 'K'.repeat(61) }],
    ['fullName', { fullName: 'Kyle\u0000Garrick' }],
    ['email', { email: 'kyle@email' }],
    ['email', { email: 42 }],
    ['password', { password: 'short1' }],
    ['password', { password: 'onlyletters' }],
    ['password', { password: '1234567890' }],
    ['password', { password: `a1${'x'.repeat(127)}` }],
    ['termsAccepted', { termsAccepted: false }],
  ];
  for (const [field, change] of wrong) {
    const { status, body } = await send({ ...kyle, email: 'wrong@email.com', ...change });
    assert.equal(status, 400, JSON.stringify(change));
    assert.equal(body.error.code, 'VALIDATION_FAILED');
    assert.deepEqual(body.error.details.fields.map((f: { field: string }) => f.field), [field]);
  }
  assert.equal((await find('wrong@email.com')).length, 0);
});

test('an empty or broken request is refused politely', async () => {
  assert.equal((await send({})).body.error.details.fields.length, 4);
  assert.equal((await send('{oops')).status, 400);
  assert.equal((await send({ ...kyle, fullName: 'x'.repeat(200_000) })).status, 413);
});

test('SQL typed into a field is saved as plain text', async () => {
  const name = "Robert'); DROP TABLE users;--";
  assert.equal((await send({ ...kyle, email: 'bobby@email.com', fullName: name })).status, 201);
  assert.equal((await find('bobby@email.com'))[0].full_name, name);
});

test('tables that are up to date are not changed again', async () => {
  assert.deepEqual(await migrate(server.databaseUrl), []);
});
