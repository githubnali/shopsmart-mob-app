import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { NoTexter } from '../sms/texter.js';
import { startTestServer } from '../testing/test-server.js';

const PASSWORD = 'S3cure!pass';
type Person = { accessToken: string; refreshToken: string; user: { id: string; email: string } };

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('profile');
});
after(() => server?.stop());

const signUp = (email: string) =>
  server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true });
async function register(email: string): Promise<Person> {
  const { body } = await signUp(email);
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) })).body;
}
const me = async (person: Person) => (await server.get('/me', person.accessToken)).body;
const patch = (person: Person, path: string, body: unknown) => server.post(path, body, person.accessToken, 'PATCH');
const askPhone = (person: Person, phone: string, password = PASSWORD) => server.post('/me/phone', { phone, password }, person.accessToken);
const askEmail = (person: Person, email: string, password = PASSWORD) =>
  server.post('/me/email', { email, password }, person.accessToken);
const askRecovery = (person: Person, phone: string, name = 'Roach', id?: string) =>
  server.post('/me/recovery-phones', { id, name, phone }, person.accessToken);
const confirm = (person: Person, challengeId: string, code: string) =>
  server.post('/me/confirm', { challengeId, code }, person.accessToken);
const logIn = (identifier: string) => server.post('/auth/login', { identifier, password: PASSWORD });
const not = (code: string) => String((Number(code) + 1) % 10_000).padStart(4, '0');
const codeOf = (answer: { body: any }) => answer.body?.error?.code;

/** Asks and enters the right code. */
async function through(person: Person, asked: ReturnType<typeof askPhone>, destination: string) {
  const { status, body } = await asked;
  assert.equal(status, 202, JSON.stringify(body));
  return confirm(person, body.challengeId, server.lastCode(destination));
}
let last = 0;
const newPhone = () => `+9198${String(++last).padStart(8, '0')}`;

test('everything needs a login', async () => {
  for (const [method, path] of [
    ['PATCH', '/me'], ['POST', '/me/email'], ['POST', '/me/phone'], ['POST', '/me/confirm'], ['POST', '/me/recovery-phones'],
    ['PATCH', '/me/recovery-phones/x'], ['DELETE', '/me/recovery-phones/x'],
  ]) assert.equal((await server.post(path, {}, undefined, method)).status, 401, path);
});

test('the name is saved at once, and is there at the next login', async () => {
  const kyle = await register('name@email.com');
  const { status, body } = await patch(kyle, '/me', { fullName: '  Kylie Garrick ', email: 'sly@email.com', is_staff: true });
  assert.equal(status, 200);
  assert.equal(body.fullName, 'Kylie Garrick');
  assert.equal(body.email, 'name@email.com');
  assert.equal((await logIn('name@email.com')).body.user.fullName, 'Kylie Garrick');
  for (const fullName of ['', 'K', 'x'.repeat(61), 'a\nb', undefined]) {
    assert.equal((await patch(kyle, '/me', { fullName })).status, 400);
  }
});

test('a phone number is only saved after its code', async () => {
  const kyle = await register('phone@email.com');
  const asked = await askPhone(kyle, '+919876543210');
  assert.equal(asked.status, 202);
  assert.deepEqual([asked.body.channel, asked.body.maskedDestination, asked.body.codeLength], ['SMS', '+91******3210', 4]);
  assert.equal((await me(kyle)).phone, null);

  const code = server.lastCode('+919876543210');
  assert.ok(!JSON.stringify(asked.body).includes(code));
  const wrong = await confirm(kyle, asked.body.challengeId, not(code));
  assert.equal(wrong.status, 422);
  assert.equal(wrong.body.error.details.attemptsRemaining, 4);
  assert.equal((await me(kyle)).phone, null);

  const right = await confirm(kyle, asked.body.challengeId, code);
  assert.equal(right.status, 200);
  assert.equal(right.body.phone, '+919876543210');
  assert.equal((await logIn('phone@email.com')).body.user.phone, '+919876543210');
  assert.match(server.mails('phone@email.com').at(-1)?.subject ?? '', /phone number was changed/);
  assert.equal((await confirm(kyle, asked.body.challengeId, code)).status, 410); // works once

  for (const phone of ['9876543210', '+915876543210', '+9198765', '', undefined, 5]) {
    assert.equal((await askPhone(kyle, phone as string)).status, 400);
  }
});

test('a number of another account is refused, but only after the code', async () => {
  const [kyle, other] = [await register('mine@email.com'), await register('theirs@email.com')];
  const phone = newPhone();
  assert.equal((await through(kyle, askPhone(kyle, phone), phone)).status, 200);
  const answer = await through(other, askPhone(other, phone), phone);
  assert.equal(answer.status, 409);
  assert.equal(codeOf(answer), 'PHONE_TAKEN');
  assert.equal((await me(kyle)).phone, phone);
});

test('five wrong codes close it, and a new code opens it again', async () => {
  const kyle = await register('tries@email.com');
  const phone = newPhone();
  const { challengeId } = (await askPhone(kyle, phone)).body;
  const code = server.lastCode(phone);
  // All at once, to try to get past the limit.
  const answers = await Promise.all(Array.from({ length: 8 }, () => confirm(kyle, challengeId, not(code))));
  assert.equal(answers.filter((answer) => answer.status === 422).length, 5);
  assert.equal((await confirm(kyle, challengeId, code)).status, 410);

  assert.equal((await server.post('/auth/otp/resend', { challengeId })).status, 429); // too soon
  await server.db.query(`UPDATE verification_challenges SET last_sent_at = last_sent_at - interval '1 minute' WHERE id = $1`, [challengeId]);
  assert.equal((await server.post('/auth/otp/resend', { challengeId })).status, 200);
  assert.equal((await confirm(kyle, challengeId, server.lastCode(phone))).status, 200);
});

test('a new email needs the password and its code', async () => {
  const kyle = await register('old@email.com');
  assert.equal((await askEmail(kyle, 'new@email.com', 'Wrong1234')).status, 401);
  assert.equal((await askEmail(kyle, 'new@email.com', '')).status, 400);
  assert.equal(server.mails('new@email.com').length, 0);

  const forgot = await server.post('/auth/password/forgot', { identifier: 'old@email.com' });
  const resetCode = server.lastCode('old@email.com');
  const changed = await through(kyle, askEmail(kyle, 'new@email.com'), 'new@email.com');
  assert.equal(changed.status, 200);
  assert.equal(changed.body.email, 'new@email.com');

  assert.match(server.mails('old@email.com').at(-1)?.subject ?? '', /email address was changed/);
  assert.equal((await logIn('old@email.com')).status, 401);
  assert.equal((await logIn('new@email.com')).status, 200);
  // The reset code that is still in the old inbox no longer opens the account.
  assert.equal((await server.post('/auth/otp/verify', { challengeId: forgot.body.challengeId, code: resetCode })).status, 410);
  assert.equal((await signUp('old@email.com')).status, 201); // free again
});

test('a reset that was already started from the old inbox stops too', async () => {
  const kyle = await register('inbox@email.com');
  const forgot = await server.post('/auth/password/forgot', { identifier: 'inbox@email.com' });
  const { resetToken } = (await server.post('/auth/otp/verify', { challengeId: forgot.body.challengeId, code: server.lastCode('inbox@email.com') })).body;
  await through(kyle, askEmail(kyle, 'inbox2@email.com'), 'inbox2@email.com');
  assert.equal((await server.post('/auth/password/reset', { resetToken, newPassword: 'Thief1234' })).status, 410);
});

test('an email of another account is refused, unless it was never proven', async () => {
  const kyle = await register('a@email.com');
  await register('b@email.com');
  assert.equal(codeOf(await askEmail(kyle, 'B@email.com')), 'EMAIL_TAKEN');

  const pending = (await signUp('c@email.com')).body;
  const pendingCode = server.lastCode('c@email.com');
  assert.equal((await through(kyle, askEmail(kyle, 'c@email.com'), 'c@email.com')).body.email, 'c@email.com');
  assert.equal((await server.post('/auth/otp/verify', { challengeId: pending.challengeId, code: pendingCode })).status, 422);

  // Taken by someone else while the code was on its way.
  const asked = await askEmail(kyle, 'd@email.com');
  const code = server.lastCode('d@email.com');
  await register('d@email.com');
  assert.equal(codeOf(await confirm(kyle, asked.body.challengeId, code)), 'EMAIL_TAKEN');
  assert.equal((await me(kyle)).email, 'c@email.com');
  // Only other capitals is still your own email.
  assert.equal((await through(kyle, askEmail(kyle, 'C@email.com'), 'C@email.com')).body.email, 'C@email.com');
});

test('wrong passwords count towards the lock', async () => {
  const kyle = await register('lock@email.com');
  for (let i = 0; i < 4; i++) assert.equal(codeOf(await askEmail(kyle, 'x@email.com', 'Wrong1234')), 'INVALID_CREDENTIALS');
  assert.equal(codeOf(await askEmail(kyle, 'x@email.com', 'Wrong1234')), 'ACCOUNT_LOCKED');
  assert.equal(codeOf(await askEmail(kyle, 'x@email.com')), 'ACCOUNT_LOCKED');
});

test('a code only works for the person who asked, and at the right place', async () => {
  const [kyle, other] = [await register('k@email.com'), await register('o@email.com')];
  const phone = newPhone();
  const { challengeId } = (await askPhone(kyle, phone)).body;
  const code = server.lastCode(phone);
  assert.equal(codeOf(await confirm(other, challengeId, code)), 'OTP_INVALID');
  // Without a login, a code for a phone must not open the account.
  assert.equal(codeOf(await server.post('/auth/otp/verify', { challengeId, code })), 'OTP_INVALID');
  // And a sign-up code is not for here.
  const pending = (await signUp('p@email.com')).body;
  assert.equal(codeOf(await confirm(kyle, pending.challengeId, server.lastCode('p@email.com'))), 'OTP_INVALID');
  assert.equal((await confirm(kyle, challengeId, code)).body.phone, phone); // none of this used it up
});

test('at most 5 codes an hour, also to one number from many accounts', async () => {
  const kyle = await register('many@email.com');
  for (let i = 0; i < 5; i++) assert.equal((await askPhone(kyle, newPhone())).status, 202);
  assert.equal(codeOf(await askPhone(kyle, newPhone())), 'RATE_LIMITED');

  const stranger = newPhone();
  for (let i = 0; i < 5; i++) assert.equal((await askRecovery(await register(`r${i}@email.com`), stranger)).status, 202);
  assert.equal(codeOf(await askPhone(await register('r5@email.com'), stranger)), 'RATE_LIMITED');
});

test('recovery phones: add, rename, change the number, remove', async () => {
  const kyle = await register('rec@email.com');
  const [first, second] = [newPhone(), newPhone()];
  const added = await through(kyle, askRecovery(kyle, first, ' Roach '), first);
  assert.equal(added.status, 200);
  const [{ id, ...rest }] = added.body.recoveryPhones;
  assert.deepEqual(rest, { name: 'Roach', phone: first });
  assert.match(server.texter.sent.at(-1)?.text ?? '', /recover their Shopsmart account/);
  assert.match(server.mails('rec@email.com').at(-1)?.subject ?? '', /recovery phone was added/);

  assert.equal((await patch(kyle, `/me/recovery-phones/${id}`, { name: 'Gary' })).body.recoveryPhones[0].name, 'Gary');
  const changed = await through(kyle, askRecovery(kyle, second, 'Soap', id), second);
  assert.deepEqual(changed.body.recoveryPhones, [{ id, name: 'Soap', phone: second }]);
  assert.deepEqual((await logIn('rec@email.com')).body.user.recoveryPhones, changed.body.recoveryPhones);

  const other = await register('rec2@email.com');
  assert.equal((await patch(other, `/me/recovery-phones/${id}`, { name: 'Mine' })).status, 404);
  assert.equal((await askRecovery(other, newPhone(), 'Mine', id)).status, 404);
  await server.post(`/me/recovery-phones/${id}`, {}, other.accessToken, 'DELETE');
  assert.equal((await me(kyle)).recoveryPhones.length, 1);

  for (let i = 0; i < 2; i++) { // the second tap is fine
    const { status, body } = await server.post(`/me/recovery-phones/${id}`, {}, kyle.accessToken, 'DELETE');
    assert.deepEqual([status, body.recoveryPhones], [200, []]);
  }
  for (const [phone, name] of [['12345', 'Roach'], [first, ' '], [first, 'x'.repeat(61)]]) {
    assert.equal((await askRecovery(kyle, phone, name)).status, 400);
  }
});

test('recovery phones: no doubles, not your own number, and at most 3', async () => {
  const kyle = await register('max@email.com');
  const [own, first] = [newPhone(), newPhone()];
  await through(kyle, askPhone(kyle, own), own);
  assert.equal(codeOf(await askRecovery(kyle, own)), 'PHONE_IN_USE');
  await through(kyle, askRecovery(kyle, first), first);
  assert.equal(codeOf(await askRecovery(kyle, first)), 'PHONE_IN_USE');
  assert.equal(codeOf(await askPhone(kyle, first)), 'PHONE_IN_USE');

  for (let i = 0; i < 2; i++) {
    const phone = newPhone();
    await through(kyle, askRecovery(kyle, phone), phone);
  }
  assert.equal(codeOf(await askRecovery(kyle, newPhone())), 'TOO_MANY_RECOVERY_PHONES');
  assert.equal((await me(kyle)).recoveryPhones.length, 3);
});

test('without an SMS company, the real server refuses instead of pretending', async () => {
  await assert.rejects(new NoTexter().send(), /cannot send text messages yet/);
});
