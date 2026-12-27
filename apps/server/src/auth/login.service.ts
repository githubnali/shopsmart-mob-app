import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { Pool } from 'pg';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { CodesService, type NewCode } from './codes.service.js';
import type { LoginDetails } from './login.schema.js';
import { SessionsService } from './sessions.service.js';

// The rules from the PRD (FR-2).
const MAX_WRONG_PASSWORDS = 5;
const LOCK_MINUTES = 15;

type UserRow = {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  status: string;
  /** Wrong passwords in a row. Starts again from 0 after a lock has ended. */
  failed: number;
  locked_until: Date | null;
  locked: boolean;
};

@Injectable()
export class LoginService {
  /** Compared with when the email is unknown. See below. */
  private readonly nobodysHash = hash(randomUUID());

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly codes: CodesService,
    private readonly sessions: SessionsService,
  ) {}

  async logIn({ identifier, password, device }: LoginDetails) {
    // Problems are returned from the transaction and thrown after it: an error inside would undo the counting.
    const result = await transaction(this.pool, async (db) => {
      // FOR UPDATE makes other logins for this person wait, so many guesses at once cannot get past the limit.
      const { rows } = await db.query<UserRow>(
        `SELECT id, full_name, email, password_hash, status, locked_until,
                CASE WHEN locked_until <= now() THEN 0 ELSE failed_login_count END AS failed,
                coalesce(locked_until > now(), false) AS locked
         FROM users WHERE email = $1 AND status <> 'DELETED' FOR UPDATE`,
        [identifier],
      );
      const user = rows[0];

      if (!user) {
        // Takes as long as for a real account. A faster answer would tell that nobody has this email.
        await verify(await this.nobodysHash, password);
        return { problem: wrongDetails() };
      }
      // Checked before the password, so nobody can go on guessing during the lock.
      if (user.locked && user.locked_until) return { problem: locked(user.locked_until) };

      if (!(await verify(user.password_hash, password))) {
        const { rows: updated } = await db.query<{ locked_until: Date | null }>(
          `UPDATE users
           SET failed_login_count = $2::int,
               locked_until = CASE WHEN $2::int >= $3::int THEN now() + make_interval(mins => $4) END
           WHERE id = $1 RETURNING locked_until`,
          [user.id, user.failed + 1, MAX_WRONG_PASSWORDS, LOCK_MINUTES],
        );
        const until = updated[0].locked_until;
        return { problem: until ? locked(until) : wrongDetails() };
      }

      await db.query('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = $1', [user.id]);

      // Only someone with the right password gets to know the following.
      if (user.status === 'PENDING_VERIFICATION') return { newCode: await this.codes.create(db, user.id, user.email) };
      if (user.status !== 'ACTIVE') {
        return { problem: new ApiError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Please contact support.') };
      }
      return {
        session: {
          ...(await this.sessions.create(db, user.id, device)),
          user: { id: user.id, fullName: user.full_name, email: user.email, phone: null, isNewUser: false },
        },
      };
    });

    if (result.session) return result.session;
    throw result.newCode ? await this.unproven(result.newCode) : result.problem;
  }

  /** They signed up but never entered the code: send a new one, so the app can open the code screen. */
  private async unproven(newCode: NewCode) {
    const sent = await this.codes.send(newCode);
    return new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Please enter the code we sent to your email.', sent);
  }
}

/** Does not say which of the two was wrong. */
const wrongDetails = () =>
  new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email, phone or password. Please try again.');

function locked(until: Date) {
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  const time = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  return new ApiError(403, 'ACCOUNT_LOCKED', `Too many wrong tries. Please try again in ${time}.`, {
    lockedUntil: until.toISOString(),
  });
}
