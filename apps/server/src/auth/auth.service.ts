import { Inject, Injectable } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { Pool } from 'pg';
import { v7 as newId } from 'uuid';

import { ApiError } from '../common/api-error.js';
import { transaction } from '../database/transaction.js';
import { CodesService } from './codes.service.js';
import type { SignUp } from './signup.schema.js';

@Injectable()
export class AuthService {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly codes: CodesService,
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
      return this.codes.create(db, user.id, user.email);
    });
    return this.codes.send(newCode);
  }
}
