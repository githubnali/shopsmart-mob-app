import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { Mailer } from '../mail/mailer.js';
import { Texter } from '../sms/texter.js';

// The rules from the PRD (FR-2).
const VALID_SECONDS = 10 * 60;
const RESEND_SECONDS = 30;
const MAX_WRONG_TRIES = 5;
const MAX_SENDS_PER_HOUR = 5;
/** Anyone can ask for a code to log in with, and every text message costs money. So there is a limit for all together. */
const MAX_PHONE_LOGINS_PER_HOUR = 200;

/** What a code is for. */
export type Purpose = 'SIGNUP_EMAIL' | 'PHONE_LOGIN' | 'PASSWORD_RESET' | 'CHANGE_EMAIL' | 'CHANGE_PHONE' | 'RECOVERY_PHONE';
type Kind = { length: number; subject: string; text: (code: string) => string };

const shortText = (code: string) =>
  `Your Shopsmart code is ${code}. It works for ${VALID_SECONDS / 60} minutes. Never share it with anyone.`;

const channelOf = (destination: string) => (destination.startsWith('+') ? 'SMS' : 'EMAIL');

/** A code that opens an existing account is longer: 6 digits are 100 times harder to guess than 4. */
const kinds: Record<Purpose, Kind> = {
  SIGNUP_EMAIL: {
    length: 4,
    subject: 'Your Shopsmart code',
    text: (code) => `Your code is ${code}. It works for ${VALID_SECONDS / 60} minutes. Never share it with anyone.`,
  },
  PHONE_LOGIN: { length: 6, subject: '', text: shortText },
  PASSWORD_RESET: {
    length: 6,
    subject: 'Choose a new Shopsmart password',
    text: (code) =>
      `Your code to choose a new password is ${code}. It works for ${VALID_SECONDS / 60} minutes. ` +
      'Never share it with anyone. If you did not ask for this, you can ignore this message.',
  },
  CHANGE_EMAIL: { length: 4, subject: 'Confirm your new email for Shopsmart', text: shortText },
  CHANGE_PHONE: { length: 4, subject: '', text: shortText },
  // This goes to someone else than the account's owner, so it says what it is for.
  RECOVERY_PHONE: {
    length: 4,
    subject: '',
    text: (code) => `Someone wants to use this number to recover their Shopsmart account. If you agree, give them this code: ${code}`,
  },
};

export const CODE_SECRET = Symbol('CODE_SECRET');

export type Challenge = {
  id: string;
  /** Empty for PHONE_LOGIN: there we find out who it is after the code. */
  user_id: string | null;
  purpose: Purpose;
  /** The email address or phone number. */
  destination: string;
  payload: object | null;
  code_hash: string;
  attempts: number;
  consumed: boolean;
  expired: boolean;
  /** Seconds until the code may be sent again. */
  wait: number;
};

/** A code that is saved but not sent yet. */
export type NewCode = { challengeId: string; destination: string; purpose: Purpose; code: string };

/** Makes, sends and checks the codes that prove an email or phone belongs to someone. */
@Injectable()
export class CodesService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    @Inject(CODE_SECRET) private readonly secret: string,
    private readonly mailer: Mailer,
    private readonly texter: Texter,
  ) {}

  /**
   * Prepares a code and stops the earlier ones from working. Run it in the same transaction
   * that saved or locked the user: that also makes a second request for the same user wait for its turn.
   */
  async create(db: PoolClient, userId: string | null, destination: string, purpose: Purpose, payload?: object): Promise<NewCode> {
    // Without a user to wait for, all of these wait for each other. That also keeps the limit for all together exact.
    if (!userId) await db.query(`SELECT pg_advisory_xact_lock(hashtext('PHONE_LOGIN'))`);
    await this.checkHourlyLimit(db, userId, purpose, destination);
    await db.query(
      `UPDATE verification_challenges SET consumed_at = now()
       WHERE (user_id = $1 OR ($1::uuid IS NULL AND user_id IS NULL AND destination = $3)) AND purpose = $2 AND consumed_at IS NULL`,
      [userId, purpose, destination],
    );
    const challengeId = newId();
    const code = makeCode(purpose);
    await db.query(
      `INSERT INTO verification_challenges (id, user_id, purpose, channel, destination, code_hash, expires_at, payload)
       VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7), $8)`,
      [challengeId, userId, purpose, channelOf(destination), destination, this.scramble(challengeId, code), VALID_SECONDS, payload],
    );
    return { challengeId, destination, purpose, code };
  }

  /** Sends the code. Do this after the transaction, so nobody gets a code that was not saved. */
  async send({ challengeId, destination, purpose, code }: NewCode) {
    const { subject, text } = kinds[purpose];
    if (channelOf(destination) === 'SMS') await this.texter.send({ to: destination, text: text(code) });
    else await this.mailer.send({ to: destination, subject, text: text(code) });
    return this.describe(challengeId, destination, purpose);
  }

  /** What the app needs to know for its code screen. */
  describe(challengeId: string, destination: string, purpose: Purpose) {
    const { length } = kinds[purpose];
    const channel = channelOf(destination);
    return {
      challengeId,
      channel,
      maskedDestination: channel === 'SMS' ? maskPhone(destination) : maskEmail(destination),
      expiresInSec: VALID_SECONDS,
      resendAfterSec: RESEND_SECONDS,
      codeLength: length,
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
      await this.checkHourlyLimit(db, challenge.user_id, challenge.purpose, challenge.destination);

      const code = makeCode(challenge.purpose);
      await db.query(
        `UPDATE verification_challenges
         SET code_hash = $2, attempts = 0, send_count = send_count + 1, last_sent_at = now(),
             expires_at = now() + make_interval(secs => $3)
         WHERE id = $1`,
        [challengeId, this.scramble(challengeId, code), VALID_SECONDS],
      );
      return { challengeId, destination: challenge.destination, purpose: challenge.purpose, code };
    });
    return this.send(newCode);
  }

  /** Makes all codes of this person stop working, or only those for one purpose. */
  async cancelAll(db: PoolClient, userId: string, purpose?: Purpose) {
    await db.query(
      `UPDATE verification_challenges SET consumed_at = now()
       WHERE user_id = $1 AND consumed_at IS NULL AND ($2::otp_purpose IS NULL OR purpose = $2)`,
      [userId, purpose],
    );
  }

  /**
   * Checks a code. When it is right, it is used up and `whenRight` runs in the same transaction.
   * `fits` says which codes may be entered here. For another one the answer is the same as for a wrong code.
   */
  async check<T>(
    challengeId: string,
    code: string,
    fits: (challenge: Challenge) => boolean,
    whenRight: (db: PoolClient, challenge: Challenge) => Promise<T>,
  ): Promise<T> {
    const result = await transaction(this.pool, async (db) => {
      const challenge = await this.lock(db, challengeId);
      if (!fits(challenge)) throw wrongCode();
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
      const value = await whenRight(db, challenge);
      return { right: true as const, value };
    });

    if (result.right) return result.value;
    throw wrongCode({ attemptsRemaining: result.attemptsRemaining });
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
      `SELECT id, user_id, purpose, destination, payload, code_hash, attempts,
              consumed_at IS NOT NULL AS consumed,
              expires_at <= now() AS expired,
              ceil(extract(epoch FROM last_sent_at + make_interval(secs => $2) - now()))::int AS wait
       FROM verification_challenges WHERE id = $1 FOR UPDATE`,
      [challengeId, RESEND_SECONDS],
    );
    // The same answer as for a wrong code: "forgot password" gives an unknown email an id that does not exist.
    if (!rows[0]) throw wrongCode();
    return rows[0];
  }

  /**
   * Stops someone from filling a stranger's inbox, and from getting endless new tries.
   * People who are logged in, or log in by phone, choose the email or number themselves. There, the codes to the same one count together
   * for all accounts, so making many accounts does not help to bother someone.
   */
  private async checkHourlyLimit(db: PoolClient, userId: string | null, purpose: Purpose, destination: string) {
    if (purpose === 'PHONE_LOGIN') {
      const { rows } = await db.query<{ sent: number }>(
        `SELECT coalesce(sum(send_count), 0)::int AS sent FROM verification_challenges
         WHERE user_id IS NULL AND purpose = 'PHONE_LOGIN' AND last_sent_at > now() - interval '1 hour'`,
      );
      if (rows[0].sent >= MAX_PHONE_LOGINS_PER_HOUR) {
        throw new ApiError(429, 'RATE_LIMITED', 'Logging in by phone is very busy right now. Please use your email, or try again later.');
      }
    }
    const { rows } = await db.query<{ sent: number; wait: number }>(
      `SELECT coalesce(sum(send_count), 0)::int AS sent,
              coalesce(ceil(extract(epoch FROM max(last_sent_at) + interval '1 hour' - now())), 0)::int AS wait
       FROM verification_challenges
       WHERE last_sent_at > now() - interval '1 hour'
         AND ((user_id = $1 AND purpose = $2)
           OR (destination = $3 AND $4 AND purpose IN ('CHANGE_EMAIL', 'CHANGE_PHONE', 'RECOVERY_PHONE', 'PHONE_LOGIN')))`,
      [userId, purpose, destination, purpose !== 'SIGNUP_EMAIL' && purpose !== 'PASSWORD_RESET'],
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

const wrongCode = (details?: Record<string, unknown>) =>
  new ApiError(422, 'OTP_INVALID', 'That code is not correct. Please check it, or ask for a new one.', details);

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

/** +919876543210 -> +91******3210 */
const maskPhone = (phone: string) => `${phone.slice(0, 3)}******${phone.slice(-4)}`;
