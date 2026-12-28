import { Inject, Injectable } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { readProfile } from '../me/read-profile.js';
import { CodesService, consumed } from './codes.service.js';
import type { Device } from './login.schema.js';
import { PasswordService } from './password.service.js';
import { SessionsService } from './sessions.service.js';
import type { SignUp } from './signup.schema.js';

@Injectable()
export class AuthService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly codes: CodesService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
  ) {}

  /** Saves a new person and emails them a code. They cannot log in until they enter it. */
  async signUp({ fullName, email, password }: SignUp) {
    // Argon2id scrambles the password in a way that cannot be undone, and differently for every person.
    const passwordHash = await hash(password);

    const newCode = await transaction(this.pool, async (db) => {
      // An email that was never proven may sign up again, for example after a typing mistake in the password.
      // One command does the check and the saving, so two sign-ups at the same moment cannot both win.
      const { rows } = await db.query<{ id: string; email: string }>(
        `INSERT INTO users (id, full_name, email, password_hash, terms_accepted_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (email) DO UPDATE
           SET full_name = excluded.full_name,
               password_hash = excluded.password_hash,
               terms_accepted_at = excluded.terms_accepted_at,
               updated_at = now()
           WHERE users.status = 'PENDING_VERIFICATION'
         RETURNING id, email`,
        [newId(), fullName, email, passwordHash],
      );
      const user = rows[0];
      if (!user) throw new ApiError(409, 'EMAIL_TAKEN', 'This email already has an account. Please log in.');

      // Earlier codes must stop working here. Otherwise a stranger could sign up again with someone's email and
      // their own password, and the owner's first code would then approve the stranger's password.
      return this.codes.create(db, user.id, user.email, 'SIGNUP_EMAIL');
    });
    return this.codes.send(newCode);
  }

  /** Checks a code. A sign-up code logs the person in, and a reset code lets them choose a new password. */
  verifyCode(challengeId: string, code: string, device?: Device) {
    return this.codes.check(
      challengeId,
      code,
      // No login is needed here, so codes for changing an account are not accepted. Those go to /me/confirm.
      ({ purpose }) => purpose === 'SIGNUP_EMAIL' || purpose === 'PASSWORD_RESET',
      async (db, { user_id: userId, purpose }) =>
        purpose === 'PASSWORD_RESET' ? this.passwords.createToken(db, userId) : this.activate(db, userId, device),
    );
  }

  private async activate(db: PoolClient, userId: string, device?: Device) {
    const { rowCount } = await db.query(
      `UPDATE users SET status = 'ACTIVE', email_verified_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'PENDING_VERIFICATION'`,
      [userId],
    );
    if (!rowCount) throw consumed();
    return {
      ...(await this.sessions.create(db, userId, device)),
      user: { ...(await readProfile(db, userId)), isNewUser: true },
    };
  }
}
