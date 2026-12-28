import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { after, before, test } from 'node:test';

import { readConfig } from '../config.js';
import { startTestServer } from '../testing/test-server.js';
import { AccessTokens } from './access-tokens.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('login');
});
after(() => server?.stop());

const PASSWORD = 'S3cure!pass';
const logIn = (identifier: string, password = PASSWORD, device?: object) =>
  server.post('/auth/login', { identifier, password, device });

const signUp = (email: string) =>
  server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true });

/** Signs up and enters the code. Gives back the session. */
async function register(email: string) {
  const { body } = await signUp(email);
  const answer = await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) });
  assert.equal(answer.status, 200);
  return answer.body;
}

test('entering the code logs a new person in', async () => {
  const session = await register('new@email.com');
  assert.equal(session.user.isNewUser, true);
  const { status, body } = await server.get('/me', session.accessToken);
  assert.equal(status, 200);
  assert.deepEqual(body, { id: session.user.id, fullName: 'Kyle Garrick', email: 'new@email.com', phone: null, recoveryPhones: [] });
});

test('the right password logs in, whatever the capitals in the email', async () => {
  await register('kyle@email.com');
  const { status, body } = await logIn(' Kyle@Email.com ', PASSWORD, { id: 'ios-1', name: 'iPhone 15' });
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body).sort(), ['accessToken', 'accessTokenExpiresIn', 'refreshToken', 'user']);
  assert.equal(body.accessTokenExpiresIn, 900);
  assert.equal(body.user.isNewUser, false);
  assert.equal((await server.get('/me', body.accessToken)).body.email, 'kyle@email.com');

  const { rows } = await server.db.query('SELECT * FROM sessions WHERE user_id = $1 ORDER BY created_at DESC', [
    body.user.id,
  ]);
  assert.equal(rows.length, 2); // from the code, and from this login
  assert.equal(rows[0].device_name, 'iPhone 15');
  assert.ok(!JSON.stringify(rows).includes(body.refreshToken));
});

test('a wrong password and an unknown email get the same answer', async () => {
  await register('same@email.com');
  const wrong = await logIn('same@email.com', 'Wrong1234');
  const unknown = await logIn('nobody@email.com');
  for (const answer of [wrong, unknown]) {
    assert.equal(answer.status, 401);
    delete answer.body.error.requestId;
  }
  assert.deepEqual(wrong.body, unknown.body);
});

test('5 wrong passwords lock the account for 15 minutes, even for the right one', async () => {
  await register('lock@email.com');
  for (let i = 0; i < 4; i++) assert.equal((await logIn('lock@email.com', 'Wrong1234')).status, 401);
  const fifth = await logIn('lock@email.com', 'Wrong1234');
  assert.equal(fifth.status, 403);
  assert.equal(fifth.body.error.code, 'ACCOUNT_LOCKED');
  const minutes = (Date.parse(fifth.body.error.details.lockedUntil) - Date.now()) / 60_000;
  assert.ok(minutes > 14 && minutes <= 15.1, String(minutes));
  assert.equal((await logIn('lock@email.com')).body.error.code, 'ACCOUNT_LOCKED');

  await server.db.query("UPDATE users SET locked_until = now() - interval '1 second' WHERE email = 'lock@email.com'");
  assert.equal((await logIn('lock@email.com', 'Wrong1234')).status, 401); // counting starts again
  assert.equal((await logIn('lock@email.com')).status, 200);
});

test('the right password starts the counting again', async () => {
  await register('reset@email.com');
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) assert.equal((await logIn('reset@email.com', 'Wrong1234')).status, 401);
    assert.equal((await logIn('reset@email.com')).status, 200);
  }
});

test('20 guesses at the same moment still count as at most 5', async () => {
  await register('guess@email.com');
  const answers = await Promise.all(Array.from({ length: 20 }, () => logIn('guess@email.com', 'Wrong1234')));
  assert.equal(answers.filter(({ status }) => status === 401).length, 4);
  assert.equal(answers.filter(({ status }) => status === 403).length, 16);
});

test('someone who never entered the code gets a new one, but only with the right password', async () => {
  await signUp('pending@email.com');
  assert.equal((await logIn('pending@email.com', 'Wrong1234')).status, 401);
  assert.equal(server.mails('pending@email.com').length, 1);

  const { status, body } = await logIn('pending@email.com');
  assert.equal(status, 403);
  assert.equal(body.error.code, 'EMAIL_NOT_VERIFIED');
  const code = server.lastCode('pending@email.com');
  const answer = await server.post('/auth/otp/verify', { challengeId: body.error.details.challengeId, code });
  assert.equal(answer.status, 200);
  assert.ok(answer.body.accessToken);
});

test('blocked and deleted accounts cannot log in, and their tokens stop working', async () => {
  const { accessToken } = await register('gone@email.com');
  const set = (status: string) =>
    server.db.query("UPDATE users SET status = $1::user_status WHERE email = 'gone@email.com'", [status]);
  await set('BLOCKED');
  assert.equal((await logIn('gone@email.com')).body.error.code, 'ACCOUNT_BLOCKED');
  assert.equal((await logIn('gone@email.com', 'Wrong1234')).body.error.code, 'INVALID_CREDENTIALS');
  assert.equal((await server.get('/me', accessToken)).status, 401);
  await set('DELETED');
  assert.equal((await logIn('gone@email.com')).body.error.code, 'INVALID_CREDENTIALS');
});

test('without a good token the door stays closed', async () => {
  const { accessToken, refreshToken, user } = await register('door@email.com');
  const login = { userId: user.id, sessionId: user.id };
  const strangersKey = generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' });
  const strangers = await new AccessTokens(strangersKey.toString('base64')).create(login);
  const [head, body, signature] = accessToken.split('.');
  const other = JSON.parse(Buffer.from(body, 'base64url').toString());
  const changed = Buffer.from(JSON.stringify({ ...other, sub: 'someone-else' })).toString('base64url');
  const noSignature = Buffer.from('{"alg":"none"}').toString('base64url');

  const bad = [
    undefined,
    'nonsense',
    refreshToken,
    strangers,
    `${head}.${changed}.${signature}`,
    `${noSignature}.${body}.`,
  ];
  for (const token of bad) {
    const { status, body } = await server.get('/me', token);
    assert.equal(status, 401, token);
    assert.equal(body.error.code, 'UNAUTHENTICATED');
  }
  const old = await new AccessTokens(readConfig().accessTokenKey).create(login, -60);
  assert.equal((await server.get('/me', old)).body.error.code, 'TOKEN_EXPIRED');
});

test('broken requests are refused politely', async () => {
  assert.equal((await server.post('/auth/login', {})).status, 400);
  assert.equal((await logIn('a\u0000@email.com')).status, 400);
  assert.equal((await logIn('kyle@email.com', 'x'.repeat(129))).status, 400);
  assert.equal((await logIn("' OR 1=1 --")).status, 401);
});
