import { Controller, Get, Inject } from '@nestjs/common';
import { Pool } from 'pg';

import { type Login, notLoggedIn } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';

/** GET /v1/me: the details of the person who is logged in. */
@Controller('me')
export class MeController {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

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
}
