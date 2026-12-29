import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';

import { exportJWK, generateKeyPair, SignJWT } from 'jose';

import { startTestServer } from '../testing/test-server.js';

const PASSWORD = 'S3cure!pass';
const APP = 'shopsmart://google';
const { publicKey, privateKey } = await generateKeyPair('RS256');
let signWith = privateKey;

/** Stands in for Google: gives out signed answers about `claims`. */
let claims: Record<string, unknown> = {};
let asked = new URLSearchParams();
const google = createServer(async (request, response) => {
  response.setHeader('Content-Type', 'application/json');
  if (request.url === '/keys') {
    response.end(JSON.stringify({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256', kid: 'k1' }] }));
    return;
  }
  let body = '';
  for await (const part of request) body += part;
  asked = new URLSearchParams(body);
  const token = await new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt().setExpirationTime('1h').sign(signWith);
  response.end(JSON.stringify({ id_token: token }));
});

let server: Awaited<ReturnType<typeof startTestServer>>;
before(async () => {
  await new Promise<void>((resolve) => google.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;
  server = await startTestServer('google', {
    keys: { clientId: 'client', clientSecret: 'secret', callback: 'https://api.example.com/v1/auth/google/callback' },
    addresses: { login: `${address}/login`, token: `${address}/token`, keys: `${address}/keys` },
  });
});
after(async () => {
  await server?.stop();
  google.close();
});
beforeEach(() => {
  signWith = privateKey;
});

const start = (returnTo = APP) => server.post('/auth/google/start', { returnTo });
/** The person logs in at Google and comes back. Gives the address in the app. */
async function comeBack(url: string, query: Record<string, string> = { code: 'from-google' }) {
  const state = new URL(url).searchParams.get('state')!;
  const response = await fetch(`${server.address}/auth/google/callback?${new URLSearchParams({ state, ...query })}`, { redirect: 'manual' });
  return { status: response.status, address: response.headers.get('location') };
}
const finish = (secret: string, code: string) => server.post('/auth/google/finish', { secret, code });

/** All of it. `person` changes what Google says. */
async function logIn(person: Record<string, unknown>) {
  const { url, secret } = (await start()).body;
  claims = {
    iss: 'https://accounts.google.com', aud: 'client', nonce: new URL(url).searchParams.get('nonce'),
    email_verified: true, name: 'Kyle Garrick', ...person,
  };
  const { address } = await comeBack(url);
  const code = new URL(address!).searchParams.get('code');
  return code ? finish(secret, code) : { status: 0, body: undefined };
}
async function register(email: string) {
  const { body } = await server.post('/auth/signup', { fullName: 'Kyle Garrick', email, password: PASSWORD, termsAccepted: true });
  return (await server.post('/auth/otp/verify', { challengeId: body.challengeId, code: server.lastCode(email) })).body;
}

test('someone new gets an account, and is recognised by their Google id afterwards', async () => {
  const first = await logIn({ sub: 'g1', email: 'one@gmail.com' });
  assert.equal(first.status, 200);
  assert.deepEqual([first.body.user.isNewUser, first.body.user.fullName], [true, 'Kyle Garrick']);
  assert.equal(asked.get('client_secret'), 'secret');
  const again = await logIn({ sub: 'g1', email: 'changed@gmail.com' });
  assert.deepEqual([again.body.user.isNewUser, again.body.user.id], [false, first.body.user.id]);
});

test('proves to Google that the same server started it', async () => {
  const { url } = (await start()).body;
  claims = {};
  await comeBack(url);
  const challenge = createHash('sha256').update(asked.get('code_verifier')!).digest('base64url');
  assert.equal(new URL(url).searchParams.get('code_challenge'), challenge);
});

test('opens an existing account only when Google runs the mailbox', async () => {
  const mine = await register('kyle@gmail.com');
  assert.equal((await logIn({ sub: 'g2', email: 'Kyle@gmail.com' })).body.user.id, mine.user.id);
  assert.equal((await logIn({ sub: 'g3', email: 'kyle@gmail.com' })).body.error.code, 'GOOGLE_NOT_LINKED');

  await register('kyle@other.com');
  assert.equal((await logIn({ sub: 'g4', email: 'kyle@other.com' })).body.error.code, 'GOOGLE_NOT_LINKED');
  await register('kyle@work.com');
  assert.equal((await logIn({ sub: 'g5', email: 'kyle@work.com', hd: 'work.com' })).status, 200);
});

test('a stranger who signed up with the email first keeps nothing', async () => {
  const details = { fullName: 'Stranger', email: 'victim@gmail.com', password: PASSWORD, termsAccepted: true };
  const { challengeId } = (await server.post('/auth/signup', details)).body;
  const code = server.lastCode('victim@gmail.com');
  const { body } = await logIn({ sub: 'g6', email: 'victim@gmail.com' });
  assert.deepEqual([body.user.isNewUser, body.user.fullName], [true, 'Kyle Garrick']);
  assert.equal((await server.post('/auth/login', { identifier: 'victim@gmail.com', password: PASSWORD })).status, 401);
  assert.equal((await server.post('/auth/otp/verify', { challengeId, code })).status, 410);
});

test('refuses answers that are not from Google, or not for this login', async () => {
  const person = { sub: 'g7', email: 'seven@gmail.com' };
  for (const wrong of [{ aud: 'other' }, { iss: 'https://evil.example' }, { nonce: 'other' }]) {
    assert.equal((await logIn({ ...person, ...wrong })).status, 0);
  }
  signWith = (await generateKeyPair('RS256')).privateKey;
  assert.equal((await logIn(person)).status, 0);
  signWith = privateKey;
  assert.equal((await logIn({ ...person, email_verified: false })).status, 403);
  assert.equal((await logIn(person)).status, 200);
});

test('every step works once, and the code needs its secret', async () => {
  const { url, secret } = (await start()).body;
  const other = (await start()).body;
  claims = { iss: 'accounts.google.com', aud: 'client', nonce: new URL(url).searchParams.get('nonce'), email_verified: true, sub: 'g8', email: 'eight@gmail.com' };
  const back = await comeBack(url);
  assert.equal(back.status, 302);
  assert.ok(back.address!.startsWith(APP));
  assert.equal((await comeBack(url)).status, 400);
  const code = new URL(back.address!).searchParams.get('code')!;
  assert.equal((await finish(other.secret, code)).status, 410);
  assert.equal((await finish(secret, code)).status, 200);
  assert.equal((await finish(secret, code)).status, 410);
});

test('stopping at Google goes back to the app', async () => {
  const { url } = (await start()).body;
  const { address } = await comeBack(url, { error: 'access_denied' });
  assert.equal(new URL(address!).searchParams.get('error'), 'failed');
});

test('sends people only to our own app', async () => {
  for (const good of ['http://localhost:8081/google', 'exp://192.168.1.5:8081/--/google']) assert.equal((await start(good)).status, 200);
  for (const bad of ['https://evil.example', 'http://localhost:8081.evil.example', 'javascript:alert(1)', 'nonsense', '']) {
    assert.equal((await start(bad)).status, 400, bad);
  }
});

test('blocked accounts stay closed', async () => {
  await logIn({ sub: 'g9', email: 'nine@gmail.com' });
  await server.db.query(`UPDATE users SET status = 'BLOCKED' WHERE google_id = 'g9'`);
  assert.equal((await logIn({ sub: 'g9', email: 'nine@gmail.com' })).body.error.code, 'ACCOUNT_BLOCKED');
});

test('without a password, one has to be chosen before changing or deleting the account', async () => {
  const { accessToken } = (await logIn({ sub: 'g10', email: 'ten@gmail.com' })).body;
  const remove = (password: string) => server.post('/me', { password }, accessToken, 'DELETE');
  assert.equal((await remove(PASSWORD)).body.error.code, 'NO_PASSWORD');
  const { challengeId } = (await server.post('/auth/password/forgot', { identifier: 'ten@gmail.com' })).body;
  const { resetToken } = (await server.post('/auth/otp/verify', { challengeId, code: server.lastCode('ten@gmail.com') })).body;
  await server.post('/auth/password/reset', { resetToken, newPassword: PASSWORD });
  const session = (await server.post('/auth/login', { identifier: 'ten@gmail.com', password: PASSWORD })).body;
  assert.equal((await server.post('/me', { password: PASSWORD }, session.accessToken, 'DELETE')).status, 204);
  assert.equal((await logIn({ sub: 'g10', email: 'ten@gmail.com' })).body.user.isNewUser, true);
});

test('without settings, it says so', async () => {
  const plain = await startTestServer(`nogoogle_${randomUUID().slice(0, 4)}`, { keys: undefined });
  try {
    assert.equal((await plain.post('/auth/google/start', { returnTo: APP })).body.error.code, 'GOOGLE_NOT_SET_UP');
  } finally {
    await plain.stop();
  }
});
