import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { startTestServer } from '../testing/test-server.js';

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  server = await startTestServer('sessions');
});
after(() => server?.stop());

const PASSWORD = 'S3cure!pass';
const logIn = async (email: string) => (await server.post('/auth/login', { identifier: email, password: PASSWORD })).body;
const refresh = (refreshToken: unknown) => server.post('/auth/token/refresh', { refreshToken });
const logOut = (accessToken?: string) => server.post('/auth/logout', {}, accessToken);
const me = async (accessToken: string) => (await server.get('/me', accessToken)).status;

async function register(email: string) {
  const details = { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true };
  const { body } = await server.post('/auth/signup', details);
  const code = server.lastCode(email);
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code })).body;
}

/** Moves the swaps of this person into the past, so a second use is no longer taken for a retry. */
const later = (userId: string) =>
  server.db.query(
    `UPDATE used_refresh_tokens SET used_at = used_at - interval '31 seconds'
     WHERE session_id IN (SELECT id FROM sessions WHERE user_id = $1)`,
    [userId],
  );
const reasons = async (userId: string) =>
  (await server.db.query('SELECT revoke_reason FROM sessions WHERE user_id = $1', [userId])).rows.map(
    (row) => row.revoke_reason,
  );

test('a refresh token gives a new pair, again and again', async () => {
  const first = await register('stay@email.com');
  let token = first.refreshToken;
  for (let i = 0; i < 3; i++) {
    const { status, body } = await refresh(token);
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body).sort(), ['accessToken', 'accessTokenExpiresIn', 'refreshToken']);
    assert.notEqual(body.refreshToken, token);
    assert.equal(await me(body.accessToken), 200);
    token = body.refreshToken;
    await later(first.user.id);
  }
});

test('a used token closes the login for everyone who has it, even after two more swaps', async () => {
  const { refreshToken: stolen, user } = await register('stolen@email.com');
  const thief = (await refresh((await refresh(stolen)).body.refreshToken)).body;
  assert.equal(await me(thief.accessToken), 200);
  await later(user.id);

  assert.equal((await refresh(stolen)).status, 401); // the owner's phone still has the old token
  assert.equal((await refresh(thief.refreshToken)).status, 401);
  assert.equal(await me(thief.accessToken), 401);
  assert.deepEqual(await reasons(user.id), ['TOKEN_REUSE']);
  assert.equal(await me((await logIn('stolen@email.com')).accessToken), 200);
});

test('sending the same token again within 30 seconds is fine, because the answer may have got lost', async () => {
  const { refreshToken, user } = await register('retry@email.com');
  const lost = (await refresh(refreshToken)).body;
  const retry = await refresh(refreshToken);
  assert.equal(retry.status, 200);
  await later(user.id);
  assert.equal((await refresh(retry.body.refreshToken)).status, 200);
  await later(user.id);
  // Someone who caught the lost answer is still found out.
  assert.equal((await refresh(lost.refreshToken)).status, 401);
  assert.deepEqual(await reasons(user.id), ['TOKEN_REUSE']);
});

test('ten swaps at the same moment do not break the login', async () => {
  const { refreshToken } = await register('busy@email.com');
  const answers = await Promise.all(Array.from({ length: 10 }, () => refresh(refreshToken)));
  assert.ok(answers.every(({ status }) => status === 200));
  const { rows } = await server.db.query(
    `SELECT count(DISTINCT t.session_id)::int AS sessions, count(*)::int AS used
     FROM used_refresh_tokens t JOIN sessions s ON s.id = t.session_id JOIN users u ON u.id = s.user_id
     WHERE u.email = 'busy@email.com'`,
  );
  assert.deepEqual(rows[0], { sessions: 1, used: 10 });
});

test('logging out stops both tokens at once, but only on this phone', async () => {
  const phone = await register('out@email.com');
  const tablet = await logIn('out@email.com');
  const { status } = await logOut(phone.accessToken);
  assert.equal(status, 204);

  assert.equal(await me(phone.accessToken), 401);
  assert.equal((await refresh(phone.refreshToken)).status, 401);
  assert.equal((await logOut(phone.accessToken)).status, 401);
  assert.equal(await me(tablet.accessToken), 200);
  assert.equal((await refresh(tablet.refreshToken)).status, 200);
  assert.deepEqual((await reasons(phone.user.id)).sort(), ['LOGOUT', null]);
});

test('30 days without opening the app ends the login, and every use starts the 30 days again', async () => {
  const { refreshToken, user } = await register('month@email.com');
  const age = (time: string) =>
    server.db.query('UPDATE sessions SET expires_at = expires_at - $2::interval WHERE user_id = $1', [user.id, time]);
  await age('29 days');
  const { status, body } = await refresh(refreshToken);
  assert.equal(status, 200);
  await age('29 days');
  const next = await refresh(body.refreshToken);
  assert.equal(next.status, 200);
  await age('30 days 1 second');
  assert.equal((await refresh(next.body.refreshToken)).status, 401);
});

test('a blocked account cannot stay logged in', async () => {
  const { refreshToken, accessToken } = await register('blocked@email.com');
  await server.db.query("UPDATE users SET status = 'BLOCKED' WHERE email = 'blocked@email.com'");
  assert.equal((await refresh(refreshToken)).status, 401);
  assert.equal(await me(accessToken), 401);
});

test('unknown and broken tokens are refused', async () => {
  const { accessToken } = await register('broken@email.com');
  for (const token of ['nonsense', `rt_${'x'.repeat(43)}`, accessToken]) assert.equal((await refresh(token)).status, 401);
  for (const token of [undefined, '', 42, 'x'.repeat(5000)]) assert.equal((await refresh(token)).status, 400);
  assert.equal((await logOut()).status, 401);
});
