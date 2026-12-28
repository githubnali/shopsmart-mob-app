import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { Pool } from 'pg';

import type { Login } from '../auth/access-tokens.js';
import { ApiError } from '../common/api-error.js';

/**
 * Lets in only people who work in the shop. The LoginGuard runs before it, so we already know who is asking.
 * It asks the database every time, so "npm run staff -- remove" works at once.
 */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  async canActivate(context: ExecutionContext) {
    const { login } = context.switchToHttp().getRequest<Request & { login: Login }>();
    const { rowCount } = await this.pool.query('SELECT 1 FROM users WHERE id = $1 AND is_staff', [login.userId]);
    if (!rowCount) throw new ApiError(403, 'NOT_STAFF', 'This account may not use the shop page.');
    return true;
  }
}
