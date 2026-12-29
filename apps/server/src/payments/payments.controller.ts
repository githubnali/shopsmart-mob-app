import { randomBytes } from 'node:crypto';

import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin, Public } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import { type StartPayment, startPaymentSchema } from '../orders/order.schema.js';
import { escapeHtml, Gateway } from './gateway.js';
import { PaymentsService } from './payments.service.js';
import { PracticeGateway } from './practice.js';

const pageKeySchema = z.string().regex(/^[\w-]{43}$/, 'This is not a payment page');
const cardIdSchema = z.string().regex(/^[\w-]{1,100}$/, 'This is not a card');

/** The addresses under /v1/payments, for the app. */
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** What is possible, and the saved cards. */
  @Get()
  options(@CurrentLogin() { userId }: Login) {
    return this.payments.options(userId);
  }

  @Delete('cards/:id')
  removeCard(@CurrentLogin() { userId }: Login, @Param('id', new Validate(cardIdSchema)) id: string) {
    return this.payments.removeCard(userId, id);
  }

  @Post()
  start(@CurrentLogin() { userId }: Login, @Body(new Validate(startPaymentSchema)) details: StartPayment) {
    return this.payments.start(userId, details);
  }

  @Get(':id')
  status(@CurrentLogin() { userId }: Login, @Param('id', new Validate(z.uuid('This is not a payment'))) id: string) {
    return this.payments.status(userId, id);
  }
}

/**
 * The payment page, which opens in the browser of the phone. It has no login: its address contains a long secret
 * that only the app of this person got, and all it can do is pay for their cart.
 */
@Public()
@Controller('pay/:key')
export class PaymentPageController {
  constructor(
    private readonly payments: PaymentsService,
    @Inject(Gateway) private readonly gateway: Gateway | null,
  ) {}

  @Get()
  show(@Param('key', new Validate(pageKeySchema)) key: string, @Res() response: Response) {
    return this.send(key, response);
  }

  /** The buttons of the practice page. */
  @Post()
  @HttpCode(200)
  async practice(@Param('key', new Validate(pageKeySchema)) key: string, @Body() body: unknown, @Res() response: Response) {
    const { result, save } = (body ?? {}) as { result?: unknown; save?: unknown };
    if (!(this.gateway instanceof PracticeGateway) || result !== 'pay') {
      return this.send(key, response, 'This payment did not work. Try again, or go back to the app and pay in cash.');
    }
    const payment = await this.payments.forPractice(key);
    if (payment) this.gateway.pay(payment.companyOrderId, payment.customerId, save === 'yes');
    await this.payments.checkPage(key);
    return this.send(key, response);
  }

  @Post('check')
  @HttpCode(200)
  check(@Param('key', new Validate(pageKeySchema)) key: string) {
    return this.payments.checkPage(key);
  }

  private async send(key: string, response: Response, message = '') {
    const nonce = randomBytes(16).toString('base64');
    const page = await this.payments.page(key, nonce);
    const back = '<p>Close this page to go back to the app.</p>';
    const body = !page
      ? `<h1>This page does not exist</h1>${back}`
      : page.problem
        ? `<h1>Your order was not placed</h1><p>${escapeHtml(page.problem)}</p>${back}`
        : page.paid
          ? `<h1>Thank you, you paid ${page.amount}</h1><p>Your order is placed.</p>${back}`
          : page.form
            ? `<h1>Pay ${page.amount}</h1>${message && `<p class="error" role="alert">${escapeHtml(message)}</p>`}${page.form}`
            : `<h1>This page has expired</h1><p>You did not pay. Start again in the app.</p>${back}`;
    // The payment company shows its own window, and inside it the page of any bank.
    response
      .status(page ? 200 : 404)
      .set({
        'Content-Security-Policy':
          `default-src 'none'; script-src 'nonce-${nonce}' https://*.razorpay.com; style-src 'unsafe-inline'; ` +
          `img-src https: data:; font-src https: data:; connect-src 'self' https://*.razorpay.com; frame-src https:; ` +
          `form-action 'self' https:; base-uri 'none'; frame-ancestors 'none'`,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'strict-origin',
        'X-Content-Type-Options': 'nosniff',
      })
      .type('html')
      .send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shopsmart payment</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`);
  }
}

const STYLE = `body{font:16px/1.5 system-ui,sans-serif;color:#172b33;margin:0}main{max-width:400px;margin:0 auto;padding:48px 20px}
h1{font-size:24px;line-height:1.3}button{display:block;width:100%;margin-top:12px;padding:14px;border:1px solid #4b6570;border-radius:12px;
background:#4b6570;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer}button.quiet{background:#fff;color:#4b6570}
button[hidden]{display:none}label{display:block;margin:16px 0}.note{padding:12px;border-radius:12px;background:#fff3d6}.error{color:#b3261e}`;
