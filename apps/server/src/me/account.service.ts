import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { z } from 'zod';

import { type Login, notLoggedIn } from '../auth/access-tokens.js';
import { LoginService } from '../auth/login.service.js';
import { transaction } from '../database/transaction.js';
import { Mailer } from '../mail/mailer.js';
import { forgetAddresses } from '../orders/orders.service.js';

export const deleteSchema = z.object({
  password: z.string('Enter your password').min(1, 'Enter your password').max(128, 'Use at most 128 characters'),
  reason: z.enum(['NOT_USING', 'OTHER_ACCOUNT', 'PRIVACY', 'OTHER']).optional(),
});
export type DeleteAccount = z.infer<typeof deleteSchema>;

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly login: LoginService,
    private readonly mailer: Mailer,
  ) {}

  /**
   * Erases the person at once. Asks for the password again, because someone else may be holding the phone.
   * The database removes everything that belongs to the user too: logins, codes and reset tokens.
   * Orders must be kept by law, so they stay, but without the person. See forgetAddresses.
   */
  async delete({ userId }: Login, { password, reason }: DeleteAccount) {
    const result = await transaction(this.pool, async (db) => {
      const user = await this.login.lockUser(db, 'id', userId);
      if (!user) return { problem: notLoggedIn() };
      const problem = await this.login.checkPassword(db, user, password, 'Incorrect password. Please try again.');
      if (problem) return { problem }; // returned, not thrown: an error here would undo the counting of wrong tries

      await db.query('DELETE FROM users WHERE id = $1', [userId]);
      await forgetAddresses(db);
      // A random id, because the usual ones contain the time.
      await db.query('INSERT INTO account_deletions (id, reason) VALUES ($1, $2)', [randomUUID(), reason]);
      return { email: user.email };
    });
    if (!result.email) throw result.problem;

    this.mailer
      .send({
        to: result.email,
        subject: 'Your Shopsmart account was deleted',
        text: 'Your account and your details were deleted, as you asked. You are welcome to sign up again at any time.',
      })
      .catch(() => this.logger.warn('An "account deleted" email could not be sent.'));
  }
}
