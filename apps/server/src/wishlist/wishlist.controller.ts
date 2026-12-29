import { Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { z } from 'zod';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import { WishlistService } from './wishlist.service.js';

const slugSchema = z.string().max(100).regex(/^[a-z0-9-]+$/, 'This is not a product');

/** The addresses under /v1/wishlist. The person comes from the login, so nobody can see someone else's list. */
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  read(@CurrentLogin() { userId }: Login) {
    return this.wishlist.read(userId);
  }

  @Put(':slug')
  add(@CurrentLogin() { userId }: Login, @Param('slug', new Validate(slugSchema)) slug: string) {
    return this.wishlist.add(userId, slug);
  }

  @Delete(':slug')
  remove(@CurrentLogin() { userId }: Login, @Param('slug', new Validate(slugSchema)) slug: string) {
    return this.wishlist.remove(userId, slug);
  }
}
