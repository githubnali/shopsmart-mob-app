import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { Client } from 'pg';

import { createApp } from '../app.js';
import { loadEnvFile, readConfig } from '../config.js';
import { migrate } from '../database/migrate.js';
import { type Mail, Mailer } from '../mail/mailer.js';
import type { GoogleSettings } from '../auth/google.service.js';
import { EmailSender } from '../orders/email-sender.js';
import { PaymentsWorker } from '../payments/payments-worker.js';
import { PracticeGateway } from '../payments/practice.js';
import type { Eye } from '../search/eye.js';
import { type Sms, Texter } from '../sms/texter.js';

/** Keeps the emails, so a test can read the code in them. */
class TestMailer extends Mailer {
  readonly sent: Mail[] = [];
  broken = false;

  async send(mail: Mail) {
    if (this.broken) throw new Error('The email company does not answer');
    this.sent.push(mail);
  }
}

/** Keeps the text messages. */
class TestTexter extends Texter {
  readonly sent: Sms[] = [];

  async send(sms: Sms) {
    this.sent.push(sms);
  }
}

/** A real server with its own empty tables, removed at the end, so the tests never touch your data. */
export async function startTestServer(name: string, google?: Partial<GoogleSettings>, eye?: Eye) {
  loadEnvFile();
  const config = readConfig();
  const schema = `test_${name}_${process.pid}`;
  const url = new URL(config.databaseUrl);
  const db = new Client({ connectionString: url.href });
  url.searchParams.set('options', `-c search_path=${schema},public`);
  const mailer = new TestMailer();
  const texter = new TestTexter();
  const gateway = new PracticeGateway();
  let app: INestApplication | undefined;
  const uploadsFolder = await mkdtemp(join(tmpdir(), 'shopsmart-uploads-'));

  const stop = async () => {
    await app?.close();
    await db.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await db.end();
    await rm(uploadsFolder, { recursive: true, force: true });
  };

  await db.connect();
  try {
    await db.query(`CREATE SCHEMA ${schema}`);
    await db.query(`SET search_path = ${schema}, public`);
    await migrate(url.href);
    app = await createApp({ ...config, databaseUrl: url.href, shopEmail: 'shop@email.com', uploadsFolder }, { mailer, texter, gateway, google, eye });
    await app.listen(0, '127.0.0.1');
  } catch (error) {
    await stop();
    throw error;
  }
  const address = `${await app.getUrl()}/v1`;

  return {
    db,
    /** Where this server listens, including /v1. */
    address,
    databaseUrl: url.href,
    stop,
    /** Sends a request to /v1. A string is sent as it is, to test broken requests. */
    async post(path: string, body: unknown, accessToken?: string, method = 'POST') {
      const response = await fetch(address + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : undefined };
    },
    async get(path: string, accessToken?: string) {
      const response = await fetch(address + path, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      return { status: response.status, body: await response.json() };
    },
    mailer,
    texter,
    /** The payment company. */
    gateway,
    /** Gives money back and looks for missed payments. The real server does this every few seconds. */
    runPayments: () => app!.get(PaymentsWorker).run(),
    /** Sends the order emails that are due. The real server does this every few seconds. */
    sendOrderEmails: () => app!.get(EmailSender).sendWaiting(),
    mails: (to: string) => mailer.sent.filter((mail) => mail.to === to),
    /** The code in the newest email to this address, or text message to this number. */
    lastCode(to: string) {
      const messages: Sms[] = to.startsWith('+') ? texter.sent : mailer.sent;
      const code = /\b(\d{6}|\d{4})\b/.exec(messages.findLast((message) => message.to === to)?.text ?? '')?.[0];
      if (!code) throw new Error(`No code was sent to ${to}`);
      return code;
    },
  };
}
