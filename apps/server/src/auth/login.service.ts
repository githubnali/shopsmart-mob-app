import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { Pool, type PoolClient } from 'pg';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { readProfile } from '../me/read-profile.js';
import { notify } from '../notifications/notify.js';
import { CodesService, type NewCode } from './codes.service.js';
import type { Device, LoginDetails } from './login.schema.js';
import { SessionsService } from './sessions.service.js';

// The rules from the PRD (FR-2).
const MAX_WRONG_PASSWORDS = 5;
const LOCK_MINUTES = 15;

type UserRow = {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  /** False for someone who signed up with Google and never chose one. */
  has_password: boolean;
  google_id: string | null;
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
      const user = await this.lockUser(db, identifier.startsWith('+') ? 'phone' : 'email', identifier);

      if (!user) {
        // Takes as long as for a real account. A faster answer would tell that nobody has this email.
        await verify(await this.nobodysHash, password);
        return { problem: wrongDetails() };
      }
      const problem = await this.checkPassword(db, user, password);
      if (problem) return { problem };

      // Only someone with the right password gets to know the following.
      if (user.status === 'PENDING_VERIFICATION') return { newCode: await this.codes.create(db, user.id, user.email, 'SIGNUP_EMAIL') };
      return { session: await this.open(db, user, device) };
    });

    if (result.session) return result.session;
    throw result.newCode ? await this.unproven(result.newCode) : result.problem;
  }

  /** Logs in someone who has proven who they are: with a password, a code to their phone, or Google. */
  async open(db: PoolClient, user: UserRow, device?: Device) {
    if (user.status !== 'ACTIVE') throw new ApiError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Please contact support.');
    await notify(db, user.id, {
      category: 'ACCOUNT_ALERTS',
      title: 'New login',
      text: `Someone logged in to your account${device ? ` on "${device.name}"` : ''}. If this was not you, change your password now.`,
      link: { kind: 'ACCOUNT' },
    });
    return this.session(db, user.id, false, device);
  }

  /** What the app gets after logging in. */
  async session(db: PoolClient, userId: string, isNewUser: boolean, device?: Device) {
    return {
      ...(await this.sessions.create(db, userId, device)),
      user: { ...(await readProfile(db, userId)), isNewUser },
    };
  }

  /** Finds a person. FOR UPDATE makes other tries for them wait, so many guesses at once cannot pass the limit. */
  async lockUser(db: PoolClient, by: 'id' | 'email' | 'phone' | 'google_id', value: string): Promise<UserRow | undefined> {
    const { rows } = await db.query<UserRow>(
      `SELECT id, full_name, email, password_hash, has_password, google_id, status, locked_until,
              CASE WHEN locked_until <= now() THEN 0 ELSE failed_login_count END AS failed,
              coalesce(locked_until > now(), false) AS locked
       FROM users WHERE ${by} = $1 AND status <> 'DELETED' FOR UPDATE`,
      [value],
    );
    return rows[0];
  }

  /**
   * Checks the password and counts wrong tries. Gives back the problem, or nothing when it is right.
   * Return the problem from the transaction and throw it afterwards, or the counting is undone.
   */
  async checkPassword(db: PoolClient, user: UserRow, password: string, message?: string) {
    // Checked before the password, so nobody can go on guessing during the lock.
    if (user.locked && user.locked_until) return locked(user.locked_until);

    if (!(await verify(user.password_hash, password))) {
      const { rows } = await db.query<{ locked_until: Date | null }>(
        `UPDATE users
         SET failed_login_count = $2::int,
             locked_until = CASE WHEN $2::int >= $3::int THEN now() + make_interval(mins => $4) END
         WHERE id = $1 RETURNING locked_until`,
        [user.id, user.failed + 1, MAX_WRONG_PASSWORDS, LOCK_MINUTES],
      );
      const until = rows[0].locked_until;
      return until ? locked(until) : wrongDetails(message);
    }

    await db.query('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = $1', [user.id]);
    return undefined;
  }

  /** The same, for someone who is logged in and wants to change something important. */
  async askPassword(db: PoolClient, user: UserRow, password: string) {
    if (user.has_password) return this.checkPassword(db, user, password, 'Incorrect password. Please try again.');
    return new ApiError(
      403,
      'NO_PASSWORD',
      'You log in with Google, so you have no password yet. Log out and tap "Having trouble logging in?" to choose one first.',
    );
  }

  /** They signed up but never entered the code: send a new one, so the app can open the code screen. */
  private async unproven(newCode: NewCode) {
    const sent = await this.codes.send(newCode);
    return new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Please enter the code we sent to your email.', sent);
  }
}

/** Does not say which of the two was wrong. */
const wrongDetails = (message = 'Incorrect email, phone or password. Please try again.') =>
  new ApiError(401, 'INVALID_CREDENTIALS', message);

function locked(until: Date) {
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  const time = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  return new ApiError(403, 'ACCOUNT_LOCKED', `Too many wrong tries. Please try again in ${time}.`, {
    lockedUntil: until.toISOString(),
  });
}
