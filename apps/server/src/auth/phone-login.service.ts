import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { validate } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { type Challenge, CodesService } from './codes.service.js';
import type { Device } from './login.schema.js';
import { LoginService } from './login.service.js';

/** Someone new has this long to fill in the sign-up form. */
const TOKEN_MINUTES = 30;

/** Logging in, or starting to sign up, with a code sent to a phone number. */
@Injectable()
export class PhoneLoginService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly codes: CodesService,
    private readonly login: LoginService,
  ) {}

  /** Step 1. The answer is the same whether or not there is an account. */
  async start(phone: string) {
    return this.codes.send(await transaction(this.pool, (db) => this.codes.create(db, null, phone, 'PHONE_LOGIN')));
  }

  /** Step 2, after the right code: logs in, or gives a token to sign up with this number. */
  async finish(db: PoolClient, { id, destination }: Challenge, device?: Device) {
    const user = await this.login.lockUser(db, 'phone', destination);
    if (user) return this.login.open(db, user, device);
    const secret = randomBytes(32).toString('base64url');
    await db.query('UPDATE verification_challenges SET payload = $2 WHERE id = $1', [id, { tokenHash: scramble(secret) }]);
    return { phoneToken: `${id}.${secret}`, expiresInSec: TOKEN_MINUTES * 60 };
  }

  /** The number that belongs to a token from step 2. */
  async readToken(token: string): Promise<string> {
    const [id = '', secret = ''] = token.split('.');
    const { rows } = await this.pool.query<{ destination: string; hash: string | null }>(
      `SELECT destination, payload->>'tokenHash' AS hash FROM verification_challenges
       WHERE id = $1 AND purpose = 'PHONE_LOGIN' AND consumed_at > now() - make_interval(mins => $2)`,
      [validate(id) ? id : null, TOKEN_MINUTES],
    );
    if (!rows[0]?.hash || !timingSafeEqual(Buffer.from(rows[0].hash), Buffer.from(scramble(secret)))) {
      throw new ApiError(410, 'PHONE_EXPIRED', 'Please go back and confirm your phone number again.');
    }
    return rows[0].destination;
  }
}

const scramble = (token: string) => createHash('sha256').update(token).digest('hex');
