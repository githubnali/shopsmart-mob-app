import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import {
  type AddItem,
  addSchema,
  type ChangeQuantity,
  couponSchema,
  quantitySchema,
  type UseCoupon,
  variantIdSchema,
} from './cart.schema.js';
import { CartService } from './cart.service.js';

/**
 * The addresses under /v1/cart. An item is known by its `variantId`: one size of one product.
 * The person comes from the login, so nobody can open someone else's cart.
 */
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  read(@CurrentLogin() { userId }: Login) {
    return this.cart.read(userId);
  }

  @Delete()
  empty(@CurrentLogin() { userId }: Login) {
    return this.cart.empty(userId);
  }

  @Post('items')
  @HttpCode(200)
  add(@CurrentLogin() { userId }: Login, @Body(new Validate(addSchema)) item: AddItem) {
    return this.cart.add(userId, item);
  }

  @Patch('items/:variantId')
  setQuantity(
    @CurrentLogin() { userId }: Login,
    @Param('variantId', new Validate(variantIdSchema)) variantId: string,
    @Body(new Validate(quantitySchema)) { quantity }: ChangeQuantity,
  ) {
    return this.cart.setQuantity(userId, variantId, quantity);
  }

  @Delete('items/:variantId')
  remove(@CurrentLogin() { userId }: Login, @Param('variantId', new Validate(variantIdSchema)) variantId: string) {
    return this.cart.remove(userId, variantId);
  }

  @Post('coupon')
  @HttpCode(200)
  applyCoupon(@CurrentLogin() { userId }: Login, @Body(new Validate(couponSchema)) { code }: UseCoupon) {
    return this.cart.applyCoupon(userId, code);
  }

  @Delete('coupon')
  removeCoupon(@CurrentLogin() { userId }: Login) {
    return this.cart.removeCoupon(userId);
  }
}
