import { createHash, randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { type Mail, Mailer } from '../mail/mailer.js';
import { notify } from '../notifications/notify.js';
import { CodesService } from './codes.service.js';
import type { Reset } from './password.schema.js';
import { SessionsService } from './sessions.service.js';

const TOKEN_SECONDS = 10 * 60;

/** Forgot password: ask for a code, swap the code for a reset token, and swap the token for a new password. */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly codes: CodesService,
    private readonly sessions: SessionsService,
    private readonly mailer: Mailer,
  ) {}

  /** Step 1. The answer is the same whether or not there is an account, so it cannot be used to find out. */
  async forgot(identifier: string) {
    const newCode = await transaction(this.pool, async (db) => {
      const { rows } = await db.query<{ id: string; destination: string }>(
        // A phone number in our tables was always proven with a code, just like the email.
        `SELECT id, coalesce(CASE WHEN phone = $1 THEN phone END, email::text) AS destination FROM users
         WHERE (email = $1 OR phone = $1) AND status IN ('ACTIVE', 'PENDING_VERIFICATION') FOR UPDATE`,
        [identifier],
      );
      return rows[0] && this.codes.create(db, rows[0].id, rows[0].destination, 'PASSWORD_RESET');
    }).catch((error: unknown) => {
      // Telling about the limit would give away that the account exists. The last code still works.
      if (error instanceof ApiError && error.code === 'RATE_LIMITED') return undefined;
      throw error;
    });

    // Not waiting until it is sent: a slower answer would give it away too.
    if (newCode) this.codes.send(newCode).catch(() => this.logger.warn('A reset code could not be sent.'));
    return this.codes.describe(newCode?.challengeId ?? newId(), identifier, 'PASSWORD_RESET');
  }

  /** Step 2, after the right code. */
  async createToken(db: PoolClient, userId: string) {
    const resetToken = `prt_${randomBytes(32).toString('base64url')}`;
    await db.query(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(secs => $4))`,
      [newId(), userId, scramble(resetToken), TOKEN_SECONDS],
    );
    return { resetToken, expiresInSec: TOKEN_SECONDS };
  }

  /** Step 3. Logs the person out everywhere, in case someone else knew the old password. */
  async reset({ resetToken, newPassword }: Reset) {
    const tokenHash = scramble(resetToken);

    const email = await transaction(this.pool, async (db) => {
      // Locking the user first makes a second reset, or a login with the old password, wait for this one.
      await db.query(
        'SELECT 1 FROM users WHERE id = (SELECT user_id FROM password_reset_tokens WHERE token_hash = $1) FOR UPDATE',
        [tokenHash],
      );
      const { rows } = await db.query<{ user_id: string; email: string }>(
        `SELECT t.user_id, u.email FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > now()
           AND u.status IN ('ACTIVE', 'PENDING_VERIFICATION')`,
        [tokenHash],
      );
      const user = rows[0];
      if (!user) throw new ApiError(410, 'RESET_EXPIRED', 'This reset has expired. Please start again.');

      // Someone who never finished signing up got the code by email, so that is proven now as well.
      await db.query(
        `UPDATE users
         SET password_hash = $2, has_password = true, failed_login_count = 0, locked_until = NULL, status = 'ACTIVE',
             email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
         WHERE id = $1`,
        [user.user_id, await hash(newPassword)],
      );
      await db.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [
        user.user_id,
      ]);
      await this.codes.cancelAll(db, user.user_id);
      await this.sessions.closeAll(db, user.user_id, 'PASSWORD_RESET');
      await notify(db, user.user_id, {
        category: 'ACCOUNT_ALERTS',
        title: 'Password changed',
        text: 'You were logged out on all your phones. If this was not you, change your password now.',
      });
      return user.email;
    });

    // The password is already changed, so a problem with this email must not look like a failed reset.
    this.mailer.send(changed(email)).catch(() => this.logger.warn('A "password changed" email could not be sent.'));
  }
}

const changed = (to: string): Mail => ({
  to,
  subject: 'Your Shopsmart password was changed',
  text:
    'Your password was just changed, and you were logged out on all your phones. ' +
    'If this was not you, choose a new password with "Having trouble logging in?" on the login page.',
});

/** A quick scramble is enough here: unlike a password, the token is random and far too long to guess. */
const scramble = (token: string) => createHash('sha256').update(token).digest('hex');
