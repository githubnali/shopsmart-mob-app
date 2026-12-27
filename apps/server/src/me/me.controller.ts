import { Body, Controller, Delete, Get, HttpCode, Inject } from '@nestjs/common';
import { Pool } from 'pg';

import { type Login, notLoggedIn } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import { AccountService, type DeleteAccount, deleteSchema } from './account.service.js';

/** The addresses under /v1/me: for the person who is logged in. */
@Controller('me')
export class MeController {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly account: AccountService,
  ) {}

  @Get()
  async me(@CurrentLogin() { userId }: Login) {
    // The id comes from the token, never from the request, so nobody can ask for someone else's details.
    const { rows } = await this.pool.query(
      `SELECT id, full_name AS "fullName", email, NULL AS phone FROM users WHERE id = $1 AND status = 'ACTIVE'`,
      [userId],
    );
    if (!rows[0]) throw notLoggedIn(); // blocked or deleted after logging in
    return rows[0];
  }

  @Delete()
  @HttpCode(204)
  delete(@CurrentLogin() login: Login, @Body(new Validate(deleteSchema)) details: DeleteAccount) {
    return this.account.delete(login, details);
  }
}
