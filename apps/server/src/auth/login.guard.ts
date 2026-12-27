import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { AccessTokens, type Login, notLoggedIn } from './access-tokens.js';
import { SessionsService } from './sessions.service.js';

const PUBLIC = 'public';

/** Marks an address that works without logging in. */
export const Public = () => SetMetadata(PUBLIC, true);

/** Gives a controller the person who is asking. */
export const CurrentLogin = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<Request & { login: Login }>().login,
);

/**
 * Stands in front of every address and lets in only people who are logged in, unless it is marked @Public().
 * So an address where we forget to think about it is closed, not open.
 */
@Injectable()
export class LoginGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokens,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [context.getHandler(), context.getClass()])) return true;

    const request = context.switchToHttp().getRequest<Request & { login: Login }>();
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw notLoggedIn();
    const login = await this.tokens.check(token);
    // The token itself stays good for up to 15 minutes. Asking the database makes logging out work at once.
    if (!(await this.sessions.isOpen(login))) throw notLoggedIn();
    request.login = login;
    return true;
  }
}
