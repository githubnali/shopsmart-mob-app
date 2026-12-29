import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { v7 as newId } from 'uuid';

import { notLoggedIn } from '../auth/access-tokens.js';
import { type Challenge, CodesService } from '../auth/codes.service.js';
import { LoginService } from '../auth/login.service.js';
import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { Mailer } from '../mail/mailer.js';
import { notify } from '../notifications/notify.js';
import type { Confirm, NewEmail, NewPhone, RecoveryDetails } from './profile.schema.js';
import { type Profile, readProfile } from './read-profile.js';

const MAX_RECOVERY_PHONES = 3;

const emailTaken = () => new ApiError(409, 'EMAIL_TAKEN', 'Another account already uses this email.');
const phoneTaken = () => new ApiError(409, 'PHONE_TAKEN', 'Another account already uses this number.');
const notFound = () => new ApiError(404, 'RECOVERY_PHONE_NOT_FOUND', 'We cannot find this recovery phone.');

type Notice = { to: string; subject: string; what: string };

/**
 * Changing your own details. A new email or phone goes in two steps:
 * first we send a code to it, and only when that code comes back is it saved.
 */
@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly codes: CodesService,
    private readonly login: LoginService,
    private readonly mailer: Mailer,
  ) {}

  async read(userId: string): Promise<Profile> {
    return found(await readProfile(this.pool, userId));
  }

  async rename(userId: string, fullName: string) {
    await this.pool.query('UPDATE users SET full_name = $2, updated_at = now() WHERE id = $1', [userId, fullName]);
    return this.read(userId);
  }

  // Step 1: send a code.

  /** Asks for the password, because whoever has the email can choose a new password and take over the account. */
  async askEmail(userId: string, { email, password }: NewEmail) {
    const result = await transaction(this.pool, async (db) => {
      const user = await this.login.lockUser(db, 'id', userId);
      if (!user) return { problem: notLoggedIn() };
      const problem = await this.login.askPassword(db, user, password);
      if (problem) return { problem }; // returned, not thrown: an error here would undo the counting of wrong tries
      // Someone who signed up but never entered the code has not shown that the email is theirs.
      const { rowCount } = await db.query(
        `SELECT 1 FROM users WHERE email = $1 AND id <> $2 AND status <> 'PENDING_VERIFICATION'`,
        [email, userId],
      );
      if (rowCount) return { problem: emailTaken() };
      return { newCode: await this.codes.create(db, userId, email, 'CHANGE_EMAIL') };
    });
    if (!result.newCode) throw result.problem;
    return this.codes.send(result.newCode);
  }

  /**
   * Asks for the password too, because a phone number is enough to log in.
   * If another account has the number, we say so only after the code. Otherwise anyone could look up numbers here.
   */
  async askPhone(userId: string, { phone, password }: NewPhone) {
    const result = await transaction(this.pool, async (db) => {
      const user = await this.login.lockUser(db, 'id', userId);
      if (!user) return { problem: notLoggedIn() };
      const problem = await this.login.askPassword(db, user, password);
      if (problem) return { problem };
      await checkNotRecovery(db, userId, phone);
      return { newCode: await this.codes.create(db, userId, phone, 'CHANGE_PHONE') };
    });
    if (!result.newCode) throw result.problem;
    return this.codes.send(result.newCode);
  }

  async askRecoveryPhone(userId: string, { id, name, phone }: RecoveryDetails) {
    const newCode = await transaction(this.pool, async (db) => {
      await lock(db, userId);
      await checkRecovery(db, userId, phone, id);
      return this.codes.create(db, userId, phone, 'RECOVERY_PHONE', { id, name });
    });
    return this.codes.send(newCode);
  }

  // Step 2: the code came back, so save what it was for.

  async confirm(userId: string, { challengeId, code }: Confirm) {
    const { profile, notice } = await this.codes.check(
      challengeId,
      code,
      // Only a code this person asked for on these screens.
      (challenge) =>
        challenge.user_id === userId && ['CHANGE_EMAIL', 'CHANGE_PHONE', 'RECOVERY_PHONE'].includes(challenge.purpose),
      async (db, challenge) => {
        const before = found(await readProfile(db, userId));
        const what = await this.save(db, userId, challenge);
        await notify(db, userId, {
          category: 'ACCOUNT_ALERTS',
          title: 'Your account was changed',
          text: `Your ${what}. If this was not you, change your password now.`,
          link: { kind: 'ACCOUNT' },
        });
        // To the old email, because the person who has the new one may be a thief.
        const notice: Notice = { to: before.email, subject: `Your Shopsmart ${what}`, what };
        return { profile: found(await readProfile(db, userId)), notice };
      },
    );

    this.mailer
      .send({
        to: notice.to,
        subject: notice.subject,
        text: `Your ${notice.what}. If this was not you, choose a new password in the app at once, and contact us.`,
      })
      .catch(() => this.logger.warn('An "account changed" email could not be sent.'));
    return profile;
  }

  /** Gives back what happened, for the email about it. */
  private async save(db: PoolClient, userId: string, { purpose, destination, payload }: Challenge): Promise<string> {
    if (purpose === 'CHANGE_EMAIL') {
      await db.query(`DELETE FROM users WHERE email = $1 AND id <> $2 AND status = 'PENDING_VERIFICATION'`, [destination, userId]);
      await db
        .query('UPDATE users SET email = $2, email_verified_at = now(), updated_at = now() WHERE id = $1', [userId, destination])
        .catch(unlessTaken(emailTaken));
      await this.stopResets(db, userId);
      return 'email address was changed';
    }

    if (purpose === 'CHANGE_PHONE') {
      await checkNotRecovery(db, userId, destination);
      await db
        .query('UPDATE users SET phone = $2, updated_at = now() WHERE id = $1', [userId, destination])
        .catch(unlessTaken(phoneTaken));
      await this.stopResets(db, userId);
      return 'phone number was changed';
    }

    const { id, name } = payload as { id?: string; name: string };
    await checkRecovery(db, userId, destination, id); // things may have changed since the code was sent
    if (id) await db.query('UPDATE recovery_phones SET name = $2, phone = $3 WHERE id = $1', [id, name, destination]);
    else {
      await db.query('INSERT INTO recovery_phones (id, user_id, name, phone) VALUES ($1, $2, $3, $4)', [
        newId(), userId, name, destination,
      ]);
    }
    return `recovery phone was ${id ? 'changed' : 'added'}`;
  }

  /** Someone may still have a reset code in the old inbox, or on the old phone. */
  private async stopResets(db: PoolClient, userId: string) {
    await this.codes.cancelAll(db, userId, 'PASSWORD_RESET');
    await db.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId]);
  }

  /** Changing only the name of a recovery phone needs no code. */
  async renameRecoveryPhone(userId: string, id: string, name: string) {
    const { rowCount } = await this.pool.query('UPDATE recovery_phones SET name = $3 WHERE id = $1 AND user_id = $2', [
      id, userId, name,
    ]);
    if (!rowCount) throw notFound();
    return this.read(userId);
  }

  /** Removing one that is already gone is fine, e.g. after a second tap. */
  async removeRecoveryPhone(userId: string, id: string) {
    await this.pool.query('DELETE FROM recovery_phones WHERE id = $1 AND user_id = $2', [id, userId]);
    return this.read(userId);
  }
}

/** One change at a time for each person, so that two at once cannot get past the limit of 3. */
const lock = (db: PoolClient, userId: string) => db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);

async function checkNotRecovery(db: PoolClient, userId: string, phone: string) {
  const { rowCount } = await db.query('SELECT 1 FROM recovery_phones WHERE user_id = $1 AND phone = $2', [userId, phone]);
  if (rowCount) throw new ApiError(409, 'PHONE_IN_USE', 'This is one of your recovery phones. Remove it there first.');
}

async function checkRecovery(db: PoolClient, userId: string, phone: string, id?: string) {
  const { phone: own, recoveryPhones } = found(await readProfile(db, userId));
  if (id && !recoveryPhones.some((item) => item.id === id)) throw notFound();
  if (phone === own) throw new ApiError(409, 'PHONE_IN_USE', 'This is already your own number. Use a different one.');
  if (recoveryPhones.some((item) => item.phone === phone && item.id !== id)) {
    throw new ApiError(409, 'PHONE_IN_USE', 'You have already added this number.');
  }
  if (!id && recoveryPhones.length >= MAX_RECOVERY_PHONES) {
    throw new ApiError(422, 'TOO_MANY_RECOVERY_PHONES', `You can add at most ${MAX_RECOVERY_PHONES} recovery phones.`);
  }
}

/** Blocked or deleted after logging in. */
function found(profile: Profile | undefined): Profile {
  if (!profile) throw notLoggedIn();
  return profile;
}

/** The database itself makes sure that two accounts never have the same email or phone. 23505 is its code for that. */
const unlessTaken = (taken: () => ApiError) => (error: { code?: string }) => {
  throw error.code === '23505' ? taken() : error;
};
