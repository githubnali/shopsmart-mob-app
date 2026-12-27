import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { Mailer } from '../mail/mailer.js';

// The rules from the PRD (FR-2).
const VALID_SECONDS = 10 * 60;
const RESEND_SECONDS = 30;
const MAX_WRONG_TRIES = 5;
const MAX_SENDS_PER_HOUR = 5;

/** What a code is for. */
export type Purpose = 'SIGNUP_EMAIL' | 'PASSWORD_RESET';

/** A reset code opens an existing account, so it is longer: 6 digits are 100 times harder to guess than 4. */
const kinds: Record<Purpose, { length: number; subject: string; text: (code: string) => string }> = {
  SIGNUP_EMAIL: {
    length: 4,
    subject: 'Your Shopsmart code',
    text: (code) => `Your code is ${code}. It works for ${VALID_SECONDS / 60} minutes. Never share it with anyone.`,
  },
  PASSWORD_RESET: {
    length: 6,
    subject: 'Choose a new Shopsmart password',
    text: (code) =>
      `Your code to choose a new password is ${code}. It works for ${VALID_SECONDS / 60} minutes. ` +
      'Never share it with anyone. If you did not ask for this, you can ignore this email.',
  },
};

export const CODE_SECRET = Symbol('CODE_SECRET');

type Challenge = {
  id: string;
  user_id: string;
  purpose: Purpose;
  destination: string;
  code_hash: string;
  attempts: number;
  consumed: boolean;
  expired: boolean;
  /** Seconds until the code may be sent again. */
  wait: number;
};

/** A code that is saved but not emailed yet. */
export type NewCode = { challengeId: string; email: string; purpose: Purpose; code: string };

/** Makes, sends and checks the codes that prove an email belongs to someone. */
@Injectable()
export class CodesService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    @Inject(CODE_SECRET) private readonly secret: string,
    private readonly mailer: Mailer,
  ) {}

  /**
   * Prepares a code and stops the earlier ones from working. Run it in the same transaction
   * that saved or locked the user: that also makes a second request for the same user wait for its turn.
   */
  async create(db: PoolClient, userId: string, email: string, purpose: Purpose): Promise<NewCode> {
    await this.checkHourlyLimit(db, userId, purpose);
    await db.query(
      `UPDATE verification_challenges SET consumed_at = now()
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [userId, purpose],
    );
    const challengeId = newId();
    const code = makeCode(purpose);
    await db.query(
      `INSERT INTO verification_challenges (id, user_id, purpose, channel, destination, code_hash, expires_at)
       VALUES ($1, $2, $3, 'EMAIL', $4, $5, now() + make_interval(secs => $6))`,
      [challengeId, userId, purpose, email, this.scramble(challengeId, code), VALID_SECONDS],
    );
    return { challengeId, email, purpose, code };
  }

  /** Emails the code. Do this after the transaction, so nobody gets a code that was not saved. */
  async send({ challengeId, email, purpose, code }: NewCode) {
    const { subject, text } = kinds[purpose];
    await this.mailer.send({ to: email, subject, text: text(code) });
    return this.describe(challengeId, email, purpose);
  }

  /** What the app needs to know for its code screen. */
  describe(challengeId: string, email: string, purpose: Purpose) {
    return {
      challengeId,
      channel: 'EMAIL',
      maskedDestination: maskEmail(email),
      expiresInSec: VALID_SECONDS,
      resendAfterSec: RESEND_SECONDS,
      codeLength: kinds[purpose].length,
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
      await this.checkHourlyLimit(db, challenge.user_id, challenge.purpose);

      const code = makeCode(challenge.purpose);
      await db.query(
        `UPDATE verification_challenges
         SET code_hash = $2, attempts = 0, send_count = send_count + 1, last_sent_at = now(),
             expires_at = now() + make_interval(secs => $3)
         WHERE id = $1`,
        [challengeId, this.scramble(challengeId, code), VALID_SECONDS],
      );
      return { challengeId, email: challenge.destination, purpose: challenge.purpose, code };
    });
    return this.send(newCode);
  }

  /** Makes all codes of this person stop working. */
  async cancelAll(db: PoolClient, userId: string) {
    await db.query('UPDATE verification_challenges SET consumed_at = now() WHERE user_id = $1 AND consumed_at IS NULL', [
      userId,
    ]);
  }

  /** Checks a code. When it is right, it is used up and `whenRight` runs in the same transaction. */
  async check<T>(
    challengeId: string,
    code: string,
    whenRight: (db: PoolClient, challenge: { userId: string; purpose: Purpose }) => Promise<T>,
  ): Promise<T> {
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
        return { right: false as const, attemptsRemaining: MAX_WRONG_TRIES - challenge.attempts - 1 };
      }

      await db.query('UPDATE verification_challenges SET consumed_at = now() WHERE id = $1', [challengeId]);
      const value = await whenRight(db, { userId: challenge.user_id, purpose: challenge.purpose });
      return { right: true as const, value };
    });

    if (result.right) return result.value;
    throw new ApiError(422, 'OTP_INVALID', WRONG_CODE, { attemptsRemaining: result.attemptsRemaining });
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
      `SELECT id, user_id, purpose, destination, code_hash, attempts,
              consumed_at IS NOT NULL AS consumed,
              expires_at <= now() AS expired,
              ceil(extract(epoch FROM last_sent_at + make_interval(secs => $2) - now()))::int AS wait
       FROM verification_challenges WHERE id = $1`,
      [challengeId, RESEND_SECONDS],
    );
    // The same answer as for a wrong code: "forgot password" gives an unknown email an id that does not exist.
    if (!rows[0]) throw new ApiError(422, 'OTP_INVALID', WRONG_CODE);
    return rows[0];
  }

  /** Stops someone from filling a stranger's inbox, and from getting endless new tries. */
  private async checkHourlyLimit(db: PoolClient, userId: string, purpose: Purpose) {
    const { rows } = await db.query<{ sent: number; wait: number }>(
      `SELECT coalesce(sum(send_count), 0)::int AS sent,
              coalesce(ceil(extract(epoch FROM max(last_sent_at) + interval '1 hour' - now())), 0)::int AS wait
       FROM verification_challenges
       WHERE user_id = $1 AND purpose = $2 AND last_sent_at > now() - interval '1 hour'`,
      [userId, purpose],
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

const WRONG_CODE = 'That code is not correct. Please check it, or ask for a new one.';

export const consumed = () =>
  new ApiError(410, 'CHALLENGE_CONSUMED', 'This code was already used or replaced. Please go back and start again.');

/** "0000" to "9999", or with 6 digits. Impossible to predict. */
function makeCode(purpose: Purpose) {
  const { length } = kinds[purpose];
  return String(randomInt(10 ** length)).padStart(length, '0');
}

/** kyle@email.com -> ky**@email.com */
function maskEmail(email: string) {
  const at = email.lastIndexOf('@');
  return `${email.slice(0, at > 2 ? 2 : 1)}**${email.slice(at)}`;
}
