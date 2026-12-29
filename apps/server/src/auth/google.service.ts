import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { notify } from '../notifications/notify.js';
import { welcome } from './auth.service.js';
import { CodesService } from './codes.service.js';
import type { Device } from './login.schema.js';
import { LoginService } from './login.service.js';

export type GoogleKeys = {
  clientId: string;
  clientSecret: string;
  /** Where Google sends people back to: this server. It must be exactly the same in Google's settings. */
  callback: string;
};
export const GOOGLE = Symbol('GOOGLE');
export type GoogleSettings = {
  keys?: GoogleKeys;
  /** The app itself: only these addresses may get the answer. */
  returnTo: (address: string) => boolean;
  /** Google's own addresses. Only the tests use others. */
  addresses?: typeof GOOGLES_ADDRESSES;
};

const GOOGLES_ADDRESSES = {
  login: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  keys: 'https://www.googleapis.com/oauth2/v3/certs',
};
type Person = { id: string; email: string; proven: boolean; name: string; /** Google itself runs this mailbox. */ sure: boolean };

const failed = () => new ApiError(410, 'GOOGLE_FAILED', 'Logging in with Google did not work. Please try again.');
const random = () => randomBytes(32).toString('base64url');
const scramble = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * Logging in with Google. The app opens Google's page in the browser. Google sends the person back to this server,
 * which asks Google who it was and sends them on to the app with a code. The app swaps the code for a login,
 * together with a secret that never went through the browser. So a stolen code is worth nothing.
 */
@Injectable()
export class GoogleService {
  private readonly logger = new Logger('Google');
  private readonly addresses: typeof GOOGLES_ADDRESSES;
  private readonly googlesKeys: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    @Inject(GOOGLE) private readonly settings: GoogleSettings,
    private readonly codes: CodesService,
    private readonly login: LoginService,
  ) {
    this.addresses = settings.addresses ?? GOOGLES_ADDRESSES;
    this.googlesKeys = createRemoteJWKSet(new URL(this.addresses.keys));
  }

  /** Step 1: gives the app the address of Google's page. */
  async start(returnTo: string) {
    const { keys } = this.settings;
    if (!keys) throw new ApiError(503, 'GOOGLE_NOT_SET_UP', 'Google login is not set up yet. Please use your email or phone.');
    if (!this.settings.returnTo(returnTo)) throw new ApiError(400, 'VALIDATION_FAILED', 'This app may not log in here.');

    const [secret, state, nonce, verifier] = [random(), random(), random(), random()];
    await this.pool.query('DELETE FROM google_logins WHERE expires_at < now()');
    await this.pool.query(
      `INSERT INTO google_logins (id, secret_hash, state_hash, verifier, nonce, return_to) VALUES ($1, $2, $3, $4, $5, $6)`,
      [newId(), scramble(secret), scramble(state), verifier, nonce, returnTo],
    );
    const url = new URL(this.addresses.login);
    url.search = new URLSearchParams({
      client_id: keys.clientId,
      redirect_uri: keys.callback,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return { url: url.href, secret };
  }

  /** Step 2: the person comes back from Google. Gives the address in the app to send them on to. */
  async callback(state: unknown, code: unknown): Promise<string | undefined> {
    if (typeof state !== 'string') return undefined;
    // Emptying the state makes it work once.
    const { rows } = await this.pool.query<{ id: string; verifier: string; nonce: string; return_to: string }>(
      `UPDATE google_logins SET state_hash = id::text WHERE state_hash = $1 AND expires_at > now()
       RETURNING id, verifier, nonce, return_to`,
      [scramble(state)],
    );
    const visit = rows[0];
    if (!visit) return undefined;
    const back = new URL(visit.return_to);
    try {
      if (typeof code !== 'string') throw new Error('stopped by the person');
      const person = await this.askGoogle(code, visit.verifier, visit.nonce);
      const ownCode = random();
      await this.pool.query('UPDATE google_logins SET person = $2, code_hash = $3 WHERE id = $1', [visit.id, person, scramble(ownCode)]);
      back.searchParams.set('code', ownCode);
    } catch (error) {
      this.logger.warn(`A login did not work: ${error instanceof Error ? error.message : error}`);
      back.searchParams.set('error', 'failed');
    }
    return back.href;
  }

  /** Step 3: the app swaps the code and its secret for a login. */
  async finish(secret: string, code: string, device?: Device) {
    // Not in the transaction below, so that it also works only once when that one fails.
    const { rows } = await this.pool.query<{ person: Person }>(
      'DELETE FROM google_logins WHERE code_hash = $1 AND secret_hash = $2 AND expires_at > now() RETURNING person',
      [scramble(code), scramble(secret)],
    );
    if (!rows[0]) throw failed();
    const { person } = rows[0];
    if (!person.proven) throw new ApiError(403, 'GOOGLE_EMAIL_UNPROVEN', 'Please confirm your email at Google first.');
    const nobodysPassword = await hash(randomUUID());
    return transaction(this.pool, (db) => this.enter(db, person, nobodysPassword, device));
  }

  private async enter(db: PoolClient, person: Person, nobodysPassword: string, device?: Device) {
    const known = await this.login.lockUser(db, 'google_id', person.id);
    if (known) return this.login.open(db, known, device);

    const sameEmail = await this.login.lockUser(db, 'email', person.email);
    if (sameEmail && sameEmail.status !== 'PENDING_VERIFICATION') {
      // An address outside Google may belong to someone else by now, so Google's word is not enough to open the account.
      if (!person.sure || sameEmail.google_id) {
        throw new ApiError(409, 'GOOGLE_NOT_LINKED', 'This email already has an account. Please log in with your password or phone.');
      }
      const answer = await this.login.open(db, sameEmail, device);
      await db.query('UPDATE users SET google_id = $2, updated_at = now() WHERE id = $1', [sameEmail.id, person.id]);
      await notify(db, sameEmail.id, {
        category: 'ACCOUNT_ALERTS',
        title: 'Google login added',
        text: 'You can now log in with Google. If this was not you, change your password now.',
        link: { kind: 'ACCOUNT' },
      });
      return answer;
    }

    // Someone new. Or someone started signing up with this email but never proved it: nothing of that stays, or a
    // stranger could have chosen the password.
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO users (id, full_name, email, password_hash, has_password, google_id, status, email_verified_at, terms_accepted_at)
       VALUES ($1, $2, $3, $4, false, $5, 'ACTIVE', now(), now())
       ON CONFLICT (email) DO UPDATE
         SET full_name = excluded.full_name, password_hash = excluded.password_hash, has_password = false,
             google_id = excluded.google_id, status = 'ACTIVE', email_verified_at = now(), terms_accepted_at = now(),
             failed_login_count = 0, locked_until = NULL, updated_at = now()
         WHERE users.status = 'PENDING_VERIFICATION'
       RETURNING id`,
      [newId(), person.name, person.email, nobodysPassword, person.id],
    );
    if (!rows[0]) throw failed(); // someone else was faster
    await this.codes.cancelAll(db, rows[0].id);
    await db.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [rows[0].id]);
    await welcome(db, rows[0].id);
    return this.login.session(db, rows[0].id, true, device);
  }

  private async askGoogle(code: string, verifier: string, nonce: string): Promise<Person> {
    const { clientId, clientSecret, callback } = this.settings.keys!;
    const response = await fetch(this.addresses.token, {
      method: 'POST',
      body: new URLSearchParams({
        code, client_id: clientId, client_secret: clientSecret, redirect_uri: callback, grant_type: 'authorization_code', code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Google answered ${answer.error ?? response.status}`);

    const { payload } = await jwtVerify(String(answer.id_token), this.googlesKeys, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp', 'email'],
    });
    if (payload.nonce !== nonce) throw new Error('The answer belongs to another login');
    const email = String(payload.email);
    const name = String(payload.name ?? '').replace(/\p{Cc}/gu, '').trim().slice(0, 60);
    return {
      id: String(payload.sub),
      email,
      proven: payload.email_verified === true,
      name: name.length >= 2 ? name : email.split('@')[0]!.slice(0, 60).padEnd(2, '.'),
      sure: /@gmail\.com$/i.test(email) || typeof payload.hd === 'string',
    };
  }
}
