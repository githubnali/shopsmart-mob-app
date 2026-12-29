import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Pool } from 'pg';
import { z } from 'zod';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import {
  type List,
  listSchema,
  type Message,
  messageSchema,
  orderNumberSchema,
  orderStepSchema,
  type ProductDetails,
  productIdSchema,
  productSchema,
  rejectSchema,
  requestNumberSchema,
  requestStepSchema,
  reviewIdSchema,
} from './admin.schema.js';
import { AdminMessagesService } from './admin-messages.service.js';
import { AdminOrdersService } from './admin-orders.service.js';
import { AdminProductsService } from './admin-products.service.js';
import { readHistory } from './history.js';
import { Photos } from './photos.js';
import { StaffGuard } from './staff.guard.js';

/** The addresses under /v1/admin, for the shop page. The StaffGuard stands in front of all of them. */
@UseGuards(StaffGuard)
@Controller('admin')
export class AdminController {
  constructor(
    @Inject(Pool) private readonly pool: Pool,
    private readonly orders: AdminOrdersService,
    private readonly products: AdminProductsService,
    private readonly photos: Photos,
    private readonly messages: AdminMessagesService,
  ) {}

  /** What is waiting. The page also uses it to find out whether this account may be here. */
  @Get('todo')
  toDo() {
    return this.orders.toDo();
  }

  @Get('orders')
  readOrders(@Query(new Validate(listSchema)) list: List) {
    return this.orders.orders(list);
  }

  @Post('orders/:number/step')
  @HttpCode(200)
  moveOrder(
    @CurrentLogin() { userId }: Login,
    @Param('number', new Validate(orderNumberSchema)) number: string,
    @Body(new Validate(orderStepSchema)) { step }: { step: string },
  ) {
    return this.orders.moveOrder(userId, number, step);
  }

  @Get('requests')
  readRequests(@Query(new Validate(listSchema)) list: List) {
    return this.orders.requests(list);
  }

  @Post('requests/:number/step')
  @HttpCode(200)
  moveRequest(
    @CurrentLogin() { userId }: Login,
    @Param('number', new Validate(requestNumberSchema)) number: string,
    @Body(new Validate(requestStepSchema)) { step }: { step: string },
  ) {
    return this.orders.moveRequest(userId, number, step);
  }

  @Post('requests/:number/reject')
  @HttpCode(200)
  rejectRequest(
    @CurrentLogin() { userId }: Login,
    @Param('number', new Validate(requestNumberSchema)) number: string,
    @Body(new Validate(rejectSchema)) { reason }: { reason: string },
  ) {
    return this.orders.rejectRequest(userId, number, reason);
  }

  @Get('products')
  readProducts() {
    return this.products.list();
  }

  @Post('products')
  addProduct(@CurrentLogin() { userId }: Login, @Body(new Validate(productSchema)) details: ProductDetails) {
    return this.products.add(userId, details);
  }

  @Put('products/:id')
  changeProduct(
    @CurrentLogin() { userId }: Login,
    @Param('id', new Validate(productIdSchema)) id: string,
    @Body(new Validate(productSchema)) details: ProductDetails,
  ) {
    return this.products.change(userId, id, details);
  }

  @Post('photos')
  addPhoto(@Req() request: Request) {
    return this.photos.save(request);
  }

  @Get('reviews')
  readReviews(@Query(new Validate(listSchema)) list: List) {
    return this.messages.reviews(list);
  }

  @Post('reviews/:id/:change')
  @HttpCode(200)
  changeReview(
    @CurrentLogin() { userId }: Login,
    @Param('id', new Validate(reviewIdSchema)) id: string,
    @Param('change', new Validate(z.enum(['hide', 'show']))) change: 'hide' | 'show',
  ) {
    return this.messages.hideReview(userId, id, change === 'hide');
  }

  @Post('messages')
  @HttpCode(200)
  sendMessage(@CurrentLogin() { userId }: Login, @Body(new Validate(messageSchema)) message: Message) {
    return this.messages.send(userId, message);
  }

  @Get('history')
  history() {
    return readHistory(this.pool);
  }
}
