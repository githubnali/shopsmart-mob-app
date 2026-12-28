import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('codes');
});
after(() => server?.stop());

const signUp = async (email: string, password = 'S3cure!pass') =>
  server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password, termsAccepted: true });

async function start(email: string) {
  const { status, body } = await signUp(email);
  assert.equal(status, 201);
  return { id: body.challengeId as string, code: server.lastCode(email) };
}

const verify = (challengeId: string, code: string) => server.post('/auth/otp/verify', { challengeId, code });
const resend = (challengeId: string) => server.post('/auth/otp/resend', { challengeId });
/** A code that is certainly wrong. */
const not = (code: string) => String((Number(code) + 1) % 10_000).padStart(4, '0');
/** Moves a challenge into the past, instead of waiting. */
const age = (id: string, time: string) =>
  server.db.query(
    `UPDATE verification_challenges SET last_sent_at = last_sent_at - $2::interval, expires_at = expires_at - $2::interval
     WHERE id = $1`,
    [id, time],
  );
const statusOf = async (email: string) =>
  (await server.db.query('SELECT status, email_verified_at FROM users WHERE email = $1', [email])).rows[0];

test('the right code makes the account active, once', async () => {
  const { id, code } = await start('right@email.com');
  const { status, body } = await verify(id, code);
  assert.equal(status, 200);
  assert.equal(body.user.email, 'right@email.com');
  assert.deepEqual(Object.keys(body.user).sort(), ['email', 'fullName', 'id', 'isNewUser', 'phone', 'recoveryPhones']);
  const user = await statusOf('right@email.com');
  assert.equal(user.status, 'ACTIVE');
  assert.ok(user.email_verified_at);

  const again = await verify(id, code);
  assert.equal(again.status, 410);
  assert.equal(again.body.error.code, 'CHALLENGE_CONSUMED');
  assert.equal((await resend(id)).status, 410);
  assert.equal((await signUp('right@email.com')).body.error.code, 'EMAIL_TAKEN');
});

test('the code is not stored, and is never in the answer', async () => {
  const { body } = await signUp('hidden@email.com');
  const code = server.lastCode('hidden@email.com');
  const { rows } = await server.db.query('SELECT code_hash FROM verification_challenges WHERE id = $1', [body.challengeId]);
  assert.match(rows[0].code_hash, /^[0-9a-f]{64}$/);
  assert.deepEqual(body, {
    challengeId: body.challengeId,
    channel: 'EMAIL',
    maskedDestination: 'hi**@email.com',
    expiresInSec: 600,
    resendAfterSec: 30,
    codeLength: 4,
  });
  assert.ok(!Object.values(body).includes(code));
});

test('after 5 wrong tries even the right code is refused', async () => {
  const { id, code } = await start('wrong@email.com');
  for (const left of [4, 3, 2, 1, 0]) {
    const { status, body } = await verify(id, not(code));
    assert.equal(status, 422);
    assert.equal(body.error.code, 'OTP_INVALID');
    assert.equal(body.error.details.attemptsRemaining, left);
  }
  assert.equal((await verify(id, code)).body.error.code, 'OTP_EXPIRED');
  assert.equal((await statusOf('wrong@email.com')).status, 'PENDING_VERIFICATION');
});

test('20 guesses at the same moment still count as at most 5', async () => {
  const { id, code } = await start('guess@email.com');
  const answers = await Promise.all(Array.from({ length: 20 }, () => verify(id, not(code))));
  assert.equal(answers.filter(({ status }) => status === 422).length, 5);
  assert.equal(answers.filter(({ status }) => status === 410).length, 15);
});

test('a code stops working after 10 minutes', async () => {
  const { id, code } = await start('late@email.com');
  await age(id, '9 minutes 50 seconds');
  assert.equal((await verify(id, not(code))).status, 422);
  await age(id, '11 seconds');
  assert.equal((await verify(id, code)).body.error.code, 'OTP_EXPIRED');
});

test('a new code can be asked for after 30 seconds, and gives 5 new tries', async () => {
  const { id, code } = await start('again@email.com');
  const early = await resend(id);
  assert.equal(early.status, 429);
  assert.equal(early.body.error.code, 'OTP_RESEND_TOO_SOON');
  assert.ok(early.body.error.details.retryAfterSec > 25);
  assert.equal(early.headers.get('retry-after'), String(early.body.error.details.retryAfterSec));

  await verify(id, not(code));
  await age(id, '31 seconds');
  const answer = await resend(id);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.challengeId, id);
  const newCode = server.lastCode('again@email.com');
  assert.equal((await verify(id, not(newCode))).body.error.details.attemptsRemaining, 4);
  assert.equal((await verify(id, newCode)).status, 200);
});

test('at most 5 codes an hour, counting sign-ups and resends together', async () => {
  const email = 'many@email.com';
  let { id } = await start(email);
  for (let i = 0; i < 2; i++) {
    await age(id, '31 seconds');
    assert.equal((await resend(id)).status, 200);
  }
  await start(email);
  ({ id } = await start(email));
  await age(id, '31 seconds');
  assert.equal((await resend(id)).body.error.code, 'RATE_LIMITED');

  const before = await server.db.query('SELECT password_hash FROM users WHERE email = $1', [email]);
  assert.equal((await signUp(email, 'Another1pass')).status, 429);
  const later = await server.db.query('SELECT password_hash FROM users WHERE email = $1', [email]);
  assert.deepEqual(later.rows, before.rows); // the refused sign-up changed nothing
  assert.equal(server.mails(email).length, 5);
});

test("signing up again stops the first code, so it cannot approve someone else's password", async () => {
  const first = await start('owner@email.com');
  const second = await start('owner@email.com');
  assert.equal((await verify(first.id, first.code)).body.error.code, 'CHALLENGE_CONSUMED');
  assert.equal((await verify(first.id, second.code)).status, 410);
  assert.equal((await resend(first.id)).status, 410);
  assert.equal((await verify(second.id, second.code)).status, 200);
});

test('wrong requests are refused politely', async () => {
  assert.equal((await verify('not-an-id', '1234')).status, 400);
  assert.equal((await verify('0193f0a0-0000-7000-8000-000000000000', '1234')).status, 422);
  for (const code of ['123', '12345', 'abcd', '١٢٣٤']) {
    assert.equal((await verify('0193f0a0-0000-7000-8000-000000000000', code)).status, 400);
  }
});
