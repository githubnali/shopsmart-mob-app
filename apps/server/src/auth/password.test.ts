import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('password');
});
after(() => server?.stop());

const OLD = 'S3cure!pass';
const NEW = 'Another1pass';
const signUp = (email: string) =>
  server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: OLD, termsAccepted: true });
const logIn = (identifier: string, password: string) => server.post('/auth/login', { identifier, password });
const forgot = (identifier: string) => server.post('/auth/password/forgot', { identifier });
const verify = (challengeId: string, code: string) => server.post('/auth/otp/verify', { challengeId, code });
const reset = (resetToken: string, newPassword = NEW) => server.post('/auth/password/reset', { resetToken, newPassword });

async function register(email: string) {
  const { body } = await signUp(email);
  return (await verify(body.challengeId, server.lastCode(email))).body;
}

/** Asks for a code and enters it. */
async function getToken(email: string): Promise<string> {
  const { status, body } = await forgot(email);
  assert.equal(status, 202);
  const answer = await verify(body.challengeId, server.lastCode(email));
  assert.equal(answer.status, 200);
  assert.deepEqual(Object.keys(answer.body).sort(), ['expiresInSec', 'resetToken']);
  return answer.body.resetToken;
}

test('the code from the email lets someone choose a new password', async () => {
  await register('kyle@email.com');
  const token = await getToken('kyle@email.com');
  assert.match(server.lastCode('kyle@email.com'), /^\d{6}$/);
  assert.equal((await reset(token)).status, 204);
  assert.equal((await logIn('kyle@email.com', OLD)).status, 401);
  assert.equal((await logIn('kyle@email.com', NEW)).status, 200);
  assert.match(server.mails('kyle@email.com').at(-1)?.subject ?? '', /password was changed/);

  const { rows } = await server.db.query('SELECT token_hash FROM password_reset_tokens');
  assert.ok(!JSON.stringify(rows).includes(token));
});

test('a new password logs out every phone', async () => {
  const phone = await register('phones@email.com');
  const tablet = (await logIn('phones@email.com', OLD)).body;
  await reset(await getToken('phones@email.com'));
  for (const { accessToken, refreshToken } of [phone, tablet]) {
    assert.equal((await server.get('/me', accessToken)).status, 401);
    assert.equal((await server.post('/auth/token/refresh', { refreshToken })).status, 401);
  }
});

test('an unknown email gets the same answers as a real one, and no email', async () => {
  await register('real@email.com');
  const real = await forgot('real@email.com');
  const unknown = await forgot('fake@email.com');
  assert.equal(unknown.status, real.status);
  assert.deepEqual(Object.keys(unknown.body), Object.keys(real.body));
  assert.equal(unknown.body.maskedDestination, 'fa**@email.com');
  assert.equal(server.mails('fake@email.com').length, 0);
  const answer = await verify(unknown.body.challengeId, '123456');
  assert.equal(answer.status, 422);
  assert.equal(answer.body.error.code, 'OTP_INVALID');
});

test('a reset token works once, and for 10 minutes', async () => {
  await register('once@email.com');
  const token = await getToken('once@email.com');
  assert.equal((await reset(token, 'short')).status, 400); // a password that is too weak does not use it up
  const both = await Promise.all([reset(token), reset(token, 'Third1pass')]);
  assert.deepEqual(both.map(({ status }) => status).sort(), [204, 410]);
  assert.equal((await reset(token)).body.error.code, 'RESET_EXPIRED');

  const late = await getToken('once@email.com');
  await server.db.query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 second' WHERE used_at IS NULL");
  assert.equal((await reset(late)).status, 410);
  assert.equal((await reset('prt_nonsense')).status, 410);
});

test('one new password makes other reset codes and tokens stop working', async () => {
  await register('two@email.com');
  const first = await getToken('two@email.com');
  const second = await getToken('two@email.com');
  const { body } = await forgot('two@email.com');
  const code = server.lastCode('two@email.com');
  assert.equal((await reset(first)).status, 204);
  assert.equal((await reset(second, 'Third1pass')).status, 410);
  assert.equal((await verify(body.challengeId, code)).status, 410);
});

test('a reset opens a locked account again', async () => {
  await register('locked@email.com');
  for (let i = 0; i < 5; i++) await logIn('locked@email.com', 'Wrong1234');
  assert.equal((await logIn('locked@email.com', OLD)).body.error.code, 'ACCOUNT_LOCKED');
  await reset(await getToken('locked@email.com'));
  assert.equal((await logIn('locked@email.com', NEW)).status, 200);
});

test('it also works for someone who never entered the sign-up code', async () => {
  const { body } = await signUp('unproven@email.com');
  const signUpCode = server.lastCode('unproven@email.com');
  await reset(await getToken('unproven@email.com'));
  assert.equal((await logIn('unproven@email.com', NEW)).status, 200);
  assert.equal((await verify(body.challengeId, signUpCode)).status, 410);
});

test('at most 5 codes an hour, without telling, and the last one keeps working', async () => {
  await register('many@email.com');
  let last = '';
  for (let i = 0; i < 5; i++) last = (await forgot('many@email.com')).body.challengeId;
  const code = server.lastCode('many@email.com');
  const sixth = await forgot('many@email.com');
  assert.equal(sixth.status, 202);
  assert.equal(server.mails('many@email.com').length, 6); // the sign-up code and 5 reset codes
  assert.equal((await verify(last, code)).status, 200);
});

test('5 wrong codes stop the reset', async () => {
  await register('guess@email.com');
  const { body } = await forgot('guess@email.com');
  const code = server.lastCode('guess@email.com');
  const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, '0');
  for (let i = 0; i < 5; i++) assert.equal((await verify(body.challengeId, wrong)).status, 422);
  assert.equal((await verify(body.challengeId, code)).status, 410);
});

test('blocked accounts get no code, and phone numbers get a clear answer', async () => {
  await register('blocked@email.com');
  const token = await getToken('blocked@email.com');
  await server.db.query("UPDATE users SET status = 'BLOCKED' WHERE email = 'blocked@email.com'");
  const before = server.mails('blocked@email.com').length;
  assert.equal((await forgot('blocked@email.com')).status, 202);
  assert.equal(server.mails('blocked@email.com').length, before);
  assert.equal((await reset(token)).status, 410);
  assert.match((await forgot('9876543210')).body.error.message, /use your email/);
});
