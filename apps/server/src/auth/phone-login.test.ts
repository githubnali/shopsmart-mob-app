import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

import { TwilioTexter } from '../sms/twilio-texter.js';
import { startTestServer } from '../testing/test-server.js';

const PASSWORD = 'S3cure!pass';
type Person = { accessToken: string; user: { id: string } };
let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('phone');
});
after(() => server?.stop());

let last = 0;
const newPhone = () => `+9197${String(++last).padStart(8, '0')}`;
const start = (phone: unknown) => server.post('/auth/phone', { phone });
const verify = (challengeId: string, code: string) => server.post('/auth/otp/verify', { challengeId, code });
const signUp = (email: string, phoneToken?: string) =>
  server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true, phoneToken });
const logIn = (identifier: string, password = PASSWORD) => server.post('/auth/login', { identifier, password });
const not = (code: string) => String((Number(code) + 1) % 10 ** code.length).padStart(code.length, '0');

/** Enters the code sent to a number. */
async function through(phone: string) {
  const { body } = await start(phone);
  return verify(body.challengeId, server.lastCode(phone));
}
async function register(email: string, phoneToken?: string): Promise<Person> {
  const { body } = await signUp(email, phoneToken);
  return (await verify(body.challengeId, server.lastCode(email))).body;
}
/** Someone new, who starts with their number. */
async function registerWith(email: string, phone: string) {
  return register(email, (await through(phone)).body.phoneToken);
}

test('a new number leads to signing up, and then logs in', async () => {
  const phone = newPhone();
  const started = await start(phone);
  assert.equal(started.status, 202);
  assert.deepEqual([started.body.channel, started.body.codeLength], ['SMS', 6]);
  const { status, body } = await verify(started.body.challengeId, server.lastCode(phone));
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body).sort(), ['expiresInSec', 'phoneToken']);

  const session = await register('new@email.com', body.phoneToken);
  assert.equal((await server.get('/me', session.accessToken)).body.phone, phone);

  const again = await through(phone);
  assert.equal(again.body.user.email, 'new@email.com');
  assert.equal(again.body.user.isNewUser, false);
  assert.equal((await server.get('/me', again.body.accessToken)).status, 200);
});

test('the first answer does not tell whether there is an account', async () => {
  const known = newPhone();
  await registerWith('known@email.com', known);
  const a = await start(known);
  const b = await start(newPhone());
  assert.equal(a.status, b.status);
  assert.deepEqual(Object.keys(a.body), Object.keys(b.body));
});

test('refuses wrong numbers, wrong codes and too many tries', async () => {
  for (const phone of ['9876543210', '+15551234567', '', undefined, 5]) assert.equal((await start(phone)).status, 400);
  const phone = newPhone();
  const { challengeId } = (await start(phone)).body;
  const code = server.lastCode(phone);
  const answers = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(() => verify(challengeId, not(code))));
  assert.equal(answers.filter(({ status }) => status === 422).length, 5);
  assert.equal((await verify(challengeId, code)).status, 410);
});

test('at most 5 codes an hour to one number, and a limit for all together', async () => {
  const phone = newPhone();
  for (let i = 0; i < 5; i++) assert.equal((await start(phone)).status, 202);
  assert.equal((await start(phone)).status, 429);
  await server.db.query(
    `INSERT INTO verification_challenges (id, purpose, channel, destination, code_hash, expires_at, send_count)
     VALUES (gen_random_uuid(), 'PHONE_LOGIN', 'SMS', 'x', 'x', now(), 200)`,
  );
  assert.equal((await start(newPhone())).status, 429);
  await server.db.query(`DELETE FROM verification_challenges WHERE destination = 'x'`);
  assert.equal((await start(newPhone())).status, 202);
});

test('a number cannot be claimed without its code', async () => {
  const { body } = await start(newPhone());
  for (const token of ['x', `${body.challengeId}.x`, `${body.challengeId}.${'a'.repeat(43)}`]) {
    assert.equal((await signUp('claim@email.com', token)).status, 410);
  }
  const { phoneToken } = (await through(newPhone())).body;
  await server.db.query(`UPDATE verification_challenges SET consumed_at = now() - interval '31 minutes' WHERE purpose = 'PHONE_LOGIN'`);
  assert.equal((await signUp('claim@email.com', phoneToken)).status, 410);
});

test('a number that was taken in the meantime is left out', async () => {
  const phone = newPhone();
  const { phoneToken } = (await through(phone)).body;
  await register('first@email.com', phoneToken);
  const second = await register('second@email.com', phoneToken);
  assert.equal((await server.get('/me', second.accessToken)).body.phone, null);
});

test('a blocked account stays closed', async () => {
  const phone = newPhone();
  await registerWith('blockedphone@email.com', phone);
  await server.db.query(`UPDATE users SET status = 'BLOCKED' WHERE phone = $1`, [phone]);
  assert.equal((await through(phone)).body.error.code, 'ACCOUNT_BLOCKED');
});

test('the phone number also works with the password, however it is typed', async () => {
  const phone = newPhone();
  await registerWith('typed@email.com', phone);
  const digits = phone.slice(3);
  for (const typed of [phone, digits, `0${digits}`, `91${digits}`, `+91 ${digits.slice(0, 5)}-${digits.slice(5)}`]) {
    assert.equal((await logIn(typed)).status, 200, typed);
  }
  assert.equal((await logIn(phone, 'wrong')).status, 401);
  assert.equal((await logIn(newPhone())).status, 401);
});

test('choosing a new password works by phone', async () => {
  const phone = newPhone();
  await registerWith('forgetful@email.com', phone);
  const { status, body } = await server.post('/auth/password/forgot', { identifier: phone.slice(3) });
  assert.deepEqual([status, body.channel], [202, 'SMS']);
  const { resetToken } = (await verify(body.challengeId, server.lastCode(phone))).body;
  assert.equal((await server.post('/auth/password/reset', { resetToken, newPassword: 'N3w!password' })).status, 204);
  assert.equal((await logIn(phone, 'N3w!password')).status, 200);

  const unknown = await server.post('/auth/password/forgot', { identifier: newPhone() });
  assert.deepEqual(Object.keys(unknown.body), Object.keys(body));
});

test('a new number needs the password, and stops reset codes on the old phone', async () => {
  const [old, next] = [newPhone(), newPhone()];
  const kyle = await registerWith('swap@email.com', old);
  const ask = (password: string) => server.post('/me/phone', { phone: next, password }, kyle.accessToken);
  assert.equal((await ask('wrong')).status, 401);
  const reset = await server.post('/auth/password/forgot', { identifier: old });
  const code = server.lastCode(old);
  const { challengeId } = (await ask(PASSWORD)).body;
  assert.equal((await server.post('/me/confirm', { challengeId, code: server.lastCode(next) }, kyle.accessToken)).status, 200);
  assert.equal((await verify(reset.body.challengeId, code)).status, 410);
});

test('Twilio gets the message, and a problem does not show the number', async () => {
  let asked = { url: '', body: '', login: '' };
  let status = 201;
  const twilio = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    asked = { url: request.url!, body, login: request.headers.authorization! };
    response.writeHead(status).end('{"code":21211}');
  });
  await new Promise<void>((resolve) => twilio.listen(0, '127.0.0.1', resolve));
  try {
    const address = `http://127.0.0.1:${(twilio.address() as AddressInfo).port}`;
    const texter = new TwilioTexter({ accountId: 'AC1', token: 'secret', from: '+15550001111', address });
    await texter.send({ to: '+919876543210', text: 'Code 1' });
    assert.equal(asked.url, '/2010-04-01/Accounts/AC1/Messages.json');
    assert.deepEqual(Object.fromEntries(new URLSearchParams(asked.body)), { To: '+919876543210', Body: 'Code 1', From: '+15550001111' });
    assert.equal(asked.login, `Basic ${Buffer.from('AC1:secret').toString('base64')}`);
    status = 400;
    await assert.rejects(texter.send({ to: '+919876543210', text: 'Code 1' }), { message: /could not send/ });
  } finally {
    twilio.close();
  }
});
