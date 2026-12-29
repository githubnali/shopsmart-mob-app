import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { Smtp } from './mail/smtp-mailer.js';
import type { GoogleKeys } from './auth/google.service.js';
import type { RazorpayKeys } from './payments/razorpay.js';
import type { TwilioKeys } from './sms/twilio-texter.js';

/** Settings that differ between computers, read from .env or from the hosting service. */
export type Config = {
  host: string;
  port: number;
  databaseUrl: string;
  /** Mixed into the scrambled codes, so the database alone is not enough to work them out. */
  codeSecret: string;
  /** The private key that signs access tokens. Whoever has it can log in as anyone. */
  accessTokenKey: string;
  /** The email account to send from. Without it, emails are only written in the terminal. */
  smtp?: Smtp;
  /** Our account at Razorpay. Without it, paying online only shows a practice page. */
  razorpay?: RazorpayKeys;
  /** Our account at Twilio. Without it, text messages are only written in the terminal. */
  twilio?: TwilioKeys;
  /** Our app at Google. Without it, nobody can log in with Google. */
  google?: GoogleKeys;
  /** Where the shop wants to hear about new and cancelled orders. */
  shopEmail: string;
  /** Where the photos from the shop page are kept. */
  uploadsFolder: string;
  /** Websites that may call this server from a browser. Phones do not need this. */
  webOrigins: string[];
  /** True on the real server, where test stand-ins are not allowed. */
  production: boolean;
};

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is missing. Run "npm run db:start" to create the .env file.');

  const codeSecret = env.CODE_SECRET ?? '';
  if (codeSecret.length < 32) {
    throw new Error('CODE_SECRET is missing or shorter than 32 letters. Run "npm run db:start" to add it to .env.');
  }

  const accessTokenKey = env.ACCESS_TOKEN_KEY;
  if (!accessTokenKey) throw new Error('ACCESS_TOKEN_KEY is missing. Run "npm run db:start" to add it to .env.');

  const port = Number(env.PORT ?? 4100);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`PORT is not a valid port: ${env.PORT}`);

  const production = env.NODE_ENV === 'production';
  // The preview of the app on this computer.
  const webOrigins = env.WEB_ORIGINS?.split(',') ?? (production ? [] : ['http://localhost:8081']);

  const smtp = readSmtp(env);
  // Without any email account it is only a name in the terminal.
  const shopEmail = env.SHOP_EMAIL || smtp?.from || 'shop@localhost';
  if (!/^[^\s,@]+@[^\s,@]+$/.test(shopEmail)) throw new Error('SHOP_EMAIL must be one email address.');

  return {
    host: env.HOST ?? '127.0.0.1',
    port,
    databaseUrl,
    codeSecret,
    accessTokenKey,
    smtp,
    razorpay: readRazorpay(env),
    twilio: readTwilio(env),
    google: readGoogle(env, port),
    shopEmail,
    uploadsFolder: env.UPLOADS_FOLDER || join(import.meta.dirname, '../uploads'),
    webOrigins,
    production,
  };
}

function readSmtp(env: NodeJS.ProcessEnv): Smtp | undefined {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: password } = env;
  if (!host) return undefined;

  const port = Number(env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`SMTP_PORT is not a valid port: ${env.SMTP_PORT}`);
  }
  if (user && !password) throw new Error('SMTP_PASSWORD is missing in .env.');
  const from = env.MAIL_FROM || user;
  if (!from?.includes('@')) throw new Error('MAIL_FROM must be the email address to send from.');
  return { host, port, user, password, from };
}

function readRazorpay({ RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret }: NodeJS.ProcessEnv): RazorpayKeys | undefined {
  if (!id && !secret) return undefined;
  if (!id || !secret) throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET belong together. Fill in both in .env, or none.');
  return { id, secret };
}

function readTwilio({ TWILIO_ACCOUNT_SID: accountId, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: from }: NodeJS.ProcessEnv): TwilioKeys | undefined {
  if (!accountId && !token && !from) return undefined;
  if (!accountId || !token || !from) {
    throw new Error('TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM belong together. Fill in all three in .env, or none.');
  }
  return { accountId, token, from };
}

function readGoogle(env: NodeJS.ProcessEnv, port: number): GoogleKeys | undefined {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!clientId && !clientSecret) return undefined;
  if (!clientId || !clientSecret) throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET belong together. Fill in both in .env, or none.');
  const address = (env.PUBLIC_ADDRESS || `http://localhost:${port}`).replace(/\/+$/, '');
  return { clientId, clientSecret, callback: `${address}/v1/auth/google/callback` };
}

/** Loads .env when there is one. In production the hosting service sets the values instead. */
export function loadEnvFile() {
  if (existsSync('.env')) process.loadEnvFile('.env');
}
