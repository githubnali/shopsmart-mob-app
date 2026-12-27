import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { Mailer } from '../mail/mailer.js';
import type { Device } from './login.schema.js';
import { SessionsService } from './sessions.service.js';

// The rules from the PRD (FR-2).
const CODE_LENGTH = 4;
const VALID_SECONDS = 10 * 60;
const RESEND_SECONDS = 30;
const MAX_WRONG_TRIES = 5;
const MAX_SENDS_PER_HOUR = 5;

export const CODE_SECRET = Symbol('CODE_SECRET');

type Challenge = {
  id: string;
  user_id: string;
  destination: string;
  code_hash: string;
  attempts: number;
  consumed: boolean;
  expired: boolean;
  /** Seconds until the code may be sent again. */
  wait: number;
};

/** A code that is saved but not emailed yet. */
export type NewCode = { challengeId: string; email: string; code: string };

/** Makes, sends and checks the codes that prove an email belongs to someone. */
@Injectable()
export class CodesService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    @Inject(CODE_SECRET) private readonly secret: string,
    private readonly mailer: Mailer,
    private readonly sessions: SessionsService,
  ) {}

  /**
   * Prepares a code for a new sign-up and stops the earlier ones from working. Run it in the same transaction
   * that saved the user: that also makes a second request for the same user wait for its turn.
   */
  async create(db: PoolClient, userId: string, email: string): Promise<NewCode> {
    await this.checkHourlyLimit(db, userId);
    await db.query(
      `UPDATE verification_challenges SET consumed_at = now()
       WHERE user_id = $1 AND purpose = 'SIGNUP_EMAIL' AND consumed_at IS NULL`,
      [userId],
    );
    const challengeId = newId();
    const code = makeCode();
    await db.query(
      `INSERT INTO verification_challenges (id, user_id, purpose, channel, destination, code_hash, expires_at)
       VALUES ($1, $2, 'SIGNUP_EMAIL', 'EMAIL', $3, $4, now() + make_interval(secs => $5))`,
      [challengeId, userId, email, this.scramble(challengeId, code), VALID_SECONDS],
    );
    return { challengeId, email, code };
  }

  /** Emails the code. Do this after the transaction, so nobody gets a code that was not saved. */
  async send({ challengeId, email, code }: NewCode) {
    await this.mailer.send({
      to: email,
      subject: 'Your Shopsmart code',
      text: `Your code is ${code}. It works for ${VALID_SECONDS / 60} minutes. Never share it with anyone.`,
    });
    return {
      challengeId,
      channel: 'EMAIL',
      maskedDestination: maskEmail(email),
      expiresInSec: VALID_SECONDS,
      resendAfterSec: RESEND_SECONDS,
      codeLength: CODE_LENGTH,
    };
  }

  /** Sends a different code for the same challenge. The old code stops working. */
  async resend(challengeId: string) {
    const newCode = await transaction(this.pool, async (db): Promise<NewCode> => {
      const challenge = await this.lock(db, challengeId);
      if (challenge.consumed) throw consumed();
      if (challenge.wait > 0) {
        throw new ApiError(429, 'OTP_RESEND_TOO_SOON', `Please wait ${challenge.wait} seconds before asking again.`, {
          retryAfterSec: challenge.wait,
        });
      }
      await this.checkHourlyLimit(db, challenge.user_id);

      const code = makeCode();
      await db.query(
        `UPDATE verification_challenges
         SET code_hash = $2, attempts = 0, send_count = send_count + 1, last_sent_at = now(),
             expires_at = now() + make_interval(secs => $3)
         WHERE id = $1`,
        [challengeId, this.scramble(challengeId, code), VALID_SECONDS],
      );
      return { challengeId, email: challenge.destination, code };
    });
    return this.send(newCode);
  }

  /** Checks a code. When it is right, the account becomes active and the person is logged in. */
  async verify(challengeId: string, code: string, device?: Device) {
    const result = await transaction(this.pool, async (db) => {
      const challenge = await this.lock(db, challengeId);
      if (challenge.consumed) throw consumed();
      if (challenge.expired) throw new ApiError(410, 'OTP_EXPIRED', 'This code has expired. Please ask for a new one.');
      if (challenge.attempts >= MAX_WRONG_TRIES) {
        throw new ApiError(410, 'OTP_EXPIRED', 'Too many wrong tries. Please ask for a new code.');
      }

      if (!this.matches(challenge, code)) {
        await db.query('UPDATE verification_challenges SET attempts = attempts + 1 WHERE id = $1', [challengeId]);
        // Returned, not thrown: an error here would undo the counting.
        return { attemptsRemaining: MAX_WRONG_TRIES - challenge.attempts - 1 };
      }

      await db.query('UPDATE verification_challenges SET consumed_at = now() WHERE id = $1', [challengeId]);
      const { rows } = await db.query<{ id: string; fullName: string; email: string }>(
        `UPDATE users SET status = 'ACTIVE', email_verified_at = now(), updated_at = now()
         WHERE id = $1 AND status = 'PENDING_VERIFICATION'
         RETURNING id, full_name AS "fullName", email`,
        [challenge.user_id],
      );
      if (!rows[0]) throw consumed();
      return {
        session: {
          ...(await this.sessions.create(db, rows[0].id, device)),
          user: { ...rows[0], phone: null, isNewUser: true },
        },
      };
    });

    if (result.session) return result.session;
    throw new ApiError(422, 'OTP_INVALID', 'The code you entered is incorrect.', {
      attemptsRemaining: result.attemptsRemaining,
    });
  }

  /**
   * Finds a challenge, and makes other requests for the same user wait until this one is finished.
   * Without the waiting, someone could send many guesses at once and get past the limit of wrong tries.
   */
  private async lock(db: PoolClient, challengeId: string): Promise<Challenge> {
    await db.query(
      'SELECT 1 FROM users WHERE id = (SELECT user_id FROM verification_challenges WHERE id = $1) FOR UPDATE',
      [challengeId],
    );
    const { rows } = await db.query<Challenge>(
      `SELECT id, user_id, destination, code_hash, attempts,
              consumed_at IS NOT NULL AS consumed,
              expires_at <= now() AS expired,
              ceil(extract(epoch FROM last_sent_at + make_interval(secs => $2) - now()))::int AS wait
       FROM verification_challenges WHERE id = $1`,
      [challengeId, RESEND_SECONDS],
    );
    if (!rows[0]) throw new ApiError(404, 'NOT_FOUND', 'This code was not found. Please sign up again.');
    return rows[0];
  }

  /** Stops someone from filling a stranger's inbox, and from getting endless new tries. */
  private async checkHourlyLimit(db: PoolClient, userId: string) {
    const { rows } = await db.query<{ sent: number; wait: number }>(
      `SELECT coalesce(sum(send_count), 0)::int AS sent,
              coalesce(ceil(extract(epoch FROM max(last_sent_at) + interval '1 hour' - now())), 0)::int AS wait
       FROM verification_challenges
       WHERE user_id = $1 AND purpose = 'SIGNUP_EMAIL' AND last_sent_at > now() - interval '1 hour'`,
      [userId],
    );
    if (rows[0].sent >= MAX_SENDS_PER_HOUR) {
      throw new ApiError(429, 'RATE_LIMITED', 'Too many codes were sent. Please try again in an hour.', {
        retryAfterSec: rows[0].wait,
      });
    }
  }

  private scramble(challengeId: string, code: string) {
    return createHmac('sha256', this.secret).update(`${challengeId}:${code}`).digest('hex');
  }

  private matches(challenge: Challenge, code: string) {
    return timingSafeEqual(Buffer.from(challenge.code_hash), Buffer.from(this.scramble(challenge.id, code)));
  }
}

const consumed = () =>
  new ApiError(410, 'CHALLENGE_CONSUMED', 'This code was already used or replaced. Please log in or sign up again.');

/** "0000" to "9999", impossible to predict. */
const makeCode = () => String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');

/** kyle@email.com -> ky**@email.com */
function maskEmail(email: string) {
  const at = email.lastIndexOf('@');
  return `${email.slice(0, at > 2 ? 2 : 1)}**${email.slice(at)}`;
}
