import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createApp } from './app.js';
import { loadEnvFile, readConfig } from './config.js';

loadEnvFile();

/** Starts the server on any free port, asks for one page and stops it. */
async function ask(path: string, databaseUrl = readConfig().databaseUrl) {
  const app = await createApp({ ...readConfig(), databaseUrl });
  try {
    await app.listen(0, '127.0.0.1');
    const response = await fetch(`${await app.getUrl()}${path}`);
    return { status: response.status, headers: response.headers, body: await response.json() };
  } finally {
    await app.close();
  }
}

test('health is ok when the database answers', async () => {
  const { status, headers, body } = await ask('/v1/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok', database: 'ok' });
  assert.equal(headers.get('x-powered-by'), null);
});

test('health is 503 when the database cannot be reached, and tells nothing about it', async () => {
  const { status, body } = await ask('/v1/health', 'postgres://nobody:secret@127.0.0.1:1/none');
  assert.equal(status, 503);
  assert.equal(body.error.code, 'UPSTREAM_UNAVAILABLE');
  assert.ok(body.error.requestId);
  assert.doesNotMatch(JSON.stringify(body), /nobody|secret|ECONNREFUSED/);
});

test('an unknown address gets an error in the agreed shape', async () => {
  const { status, body } = await ask('/v1/nothing-here');
  assert.equal(status, 404);
  assert.equal(body.error.code, 'NOT_FOUND');
});

test('a browser may call the server only from our own preview', async () => {
  const app = await createApp({ ...readConfig(), webOrigins: ['http://localhost:8081'] });
  try {
    await app.listen(0, '127.0.0.1');
    const address = `${await app.getUrl()}/v1/me`;
    const allowed = async (origin: string) => {
      const headers = { Origin: origin, 'Access-Control-Request-Method': 'GET' };
      return (await fetch(address, { method: 'OPTIONS', headers })).headers.get('access-control-allow-origin');
    };
    assert.equal(await allowed('http://localhost:8081'), 'http://localhost:8081');
    assert.equal(await allowed('https://stranger.example'), null);
  } finally {
    await app.close();
  }
  assert.deepEqual(readConfig({ ...process.env, NODE_ENV: 'production', WEB_ORIGINS: undefined }).webOrigins, []);
});

test('wrong settings are refused at the start', () => {
  assert.throws(() => readConfig({}), /DATABASE_URL is missing/);
  assert.throws(() => readConfig({ DATABASE_URL: 'x', CODE_SECRET: 'short' }), /CODE_SECRET is missing/);
  const noKey = { DATABASE_URL: 'x', CODE_SECRET: 'x'.repeat(32) };
  assert.throws(() => readConfig(noKey), /ACCESS_TOKEN_KEY is missing/);
  const good = { ...noKey, ACCESS_TOKEN_KEY: 'x' };
  assert.throws(() => readConfig({ ...good, PORT: 'abc' }), /PORT is not a valid port/);

  const mail = { ...good, SMTP_HOST: 'smtp.x.example', SMTP_USER: 'me@x.example', SMTP_PASSWORD: 'secret' };
  assert.deepEqual(readConfig(mail).smtp, {
    host: 'smtp.x.example',
    port: 465,
    user: 'me@x.example',
    password: 'secret',
    from: 'me@x.example',
  });
  assert.equal(readConfig({ ...mail, SMTP_HOST: '' }).smtp, undefined);
  assert.throws(() => readConfig({ ...mail, SMTP_PASSWORD: '' }), /SMTP_PASSWORD is missing/);
  assert.throws(() => readConfig({ ...mail, SMTP_USER: 'me' }), /MAIL_FROM must be/);
});

test('a broken signing key is refused at the start', async () => {
  await assert.rejects(createApp({ ...readConfig(), accessTokenKey: 'x' }), /not a valid key/);
});

test('the real server refuses to start with the pretend emails', async () => {
  await assert.rejects(createApp({ ...readConfig(), smtp: undefined, production: true }), /SMTP settings/);
});
