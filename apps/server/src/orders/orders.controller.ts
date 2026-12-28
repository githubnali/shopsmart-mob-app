import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import {
  type AskExchange,
  type AskReturn,
  type CancelItem,
  cancelSchema,
  exchangeSchema,
  itemIdSchema,
  type PlaceOrder,
  placeOrderSchema,
  returnSchema,
} from './order.schema.js';
import { OrdersService } from './orders.service.js';
import { ReturnsService } from './returns.service.js';

/** The addresses under /v1/orders: what the person who is logged in has bought. */
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly returns: ReturnsService,
  ) {}

  @Get()
  read(@CurrentLogin() { userId }: Login) {
    return this.orders.read(userId);
  }

  @Post()
  place(@CurrentLogin() { userId }: Login, @Body(new Validate(placeOrderSchema)) order: PlaceOrder) {
    return this.orders.place(userId, order);
  }

  @Post('items/:itemId/cancel')
  @HttpCode(200)
  cancel(
    @CurrentLogin() { userId }: Login,
    @Param('itemId', new Validate(itemIdSchema)) itemId: string,
    @Body(new Validate(cancelSchema)) details: CancelItem,
  ) {
    return this.orders.cancel(userId, itemId, details);
  }

  @Post('items/:itemId/return')
  askReturn(
    @CurrentLogin() { userId }: Login,
    @Param('itemId', new Validate(itemIdSchema)) itemId: string,
    @Body(new Validate(returnSchema)) details: AskReturn,
  ) {
    return this.returns.askReturn(userId, itemId, details);
  }

  @Post('items/:itemId/exchange')
  askExchange(
    @CurrentLogin() { userId }: Login,
    @Param('itemId', new Validate(itemIdSchema)) itemId: string,
    @Body(new Validate(exchangeSchema)) details: AskExchange,
  ) {
    return this.returns.askExchange(userId, itemId, details);
  }

  /** Stops an exchange or return. */
  @Post('items/:itemId/keep')
  @HttpCode(200)
  keep(@CurrentLogin() { userId }: Login, @Param('itemId', new Validate(itemIdSchema)) itemId: string) {
    return this.returns.withdraw(userId, itemId);
  }
}
