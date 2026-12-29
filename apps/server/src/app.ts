import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AdminController } from './admin/admin.controller.js';
import { AdminMessagesService } from './admin/admin-messages.service.js';
import { AdminOrdersService } from './admin/admin-orders.service.js';
import { AdminProductsService } from './admin/admin-products.service.js';
import { Photos, SAMPLE_PHOTOS, UPLOADS_FOLDER } from './admin/photos.js';
import { AddressesController } from './addresses/addresses.controller.js';
import { AddressesService } from './addresses/addresses.service.js';
import { AccessTokens } from './auth/access-tokens.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { CODE_SECRET, CodesService } from './auth/codes.service.js';
import { LoginGuard } from './auth/login.guard.js';
import { LoginService } from './auth/login.service.js';
import { PasswordService } from './auth/password.service.js';
import { SessionsService } from './auth/sessions.service.js';
import { CartController } from './cart/cart.controller.js';
import { CartService } from './cart/cart.service.js';
import { CatalogController } from './catalog/catalog.controller.js';
import { CatalogService, PHOTOS_PATH } from './catalog/catalog.service.js';
import { ErrorsFilter } from './common/errors.filter.js';
import type { Config } from './config.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { Mailer, TerminalMailer } from './mail/mailer.js';
import { SmtpMailer } from './mail/smtp-mailer.js';
import { AccountService } from './me/account.service.js';
import { MeController } from './me/me.controller.js';
import { ProfileService } from './me/profile.service.js';
import { EmailSender, SHOP_EMAIL } from './orders/email-sender.js';
import { OrdersController } from './orders/orders.controller.js';
import { OrdersService } from './orders/orders.service.js';
import { ReturnsService } from './orders/returns.service.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { ReviewsController } from './reviews/reviews.controller.js';
import { ReviewsService } from './reviews/reviews.service.js';
import { Gateway } from './payments/gateway.js';
import { PaymentPageController, PaymentsController } from './payments/payments.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { PaymentsWorker } from './payments/payments-worker.js';
import { PracticeGateway } from './payments/practice.js';
import { Razorpay } from './payments/razorpay.js';
import { Eye, ModelEye } from './search/eye.js';
import { PhotoSearchController } from './search/photo-search.controller.js';
import { PhotoSearchService } from './search/photo-search.service.js';
import { TwilioTexter } from './sms/twilio-texter.js';
import { GOOGLE, GoogleService, type GoogleSettings } from './auth/google.service.js';
import { PhoneLoginService } from './auth/phone-login.service.js';
import { NoTexter, TerminalTexter, Texter } from './sms/texter.js';
import { WishlistController } from './wishlist/wishlist.controller.js';
import { WishlistService } from './wishlist/wishlist.service.js';

/** The companies we use. The tests use stand-ins. No gateway: paying online is not possible. */
type Outside = { mailer: Mailer; texter: Texter; gateway: Gateway | null; google?: Partial<GoogleSettings>; eye?: Eye };

/** After Google, people may only be sent to our own app: installed, in the browser, or in Expo Go while building. */
const returnToApp = (config: Config) => (address: string) => {
  const url = URL.canParse(address) ? new URL(address) : undefined;
  if (!url) return false;
  return url.protocol === 'shopsmart:' || config.webOrigins.includes(url.origin) || (!config.production && url.protocol === 'exp:');
};

/** The list of everything the server is made of. Each new feature is added here. */
@Module({})
class AppModule {
  static with(config: Config, { mailer, texter, gateway, google, eye }: Outside): DynamicModule {
    return {
      module: AppModule,
      imports: [DatabaseModule.connect(config.databaseUrl)],
      controllers: [
        HealthController,
        AuthController,
        MeController,
        CatalogController,
        CartController,
        WishlistController,
        AddressesController,
        OrdersController,
        PaymentsController,
        PaymentPageController,
        PhotoSearchController,
        ReviewsController,
        NotificationsController,
        AdminController,
      ],
      providers: [
        AuthService,
        CodesService,
        LoginService,
        SessionsService,
        PasswordService,
        PhoneLoginService,
        GoogleService,
        AccountService,
        ProfileService,
        CatalogService,
        CartService,
        WishlistService,
        AddressesService,
        OrdersService,
        ReturnsService,
        PaymentsService,
        PaymentsWorker,
        PhotoSearchService,
        EmailSender,
        AdminOrdersService,
        AdminProductsService,
        AdminMessagesService,
        ReviewsService,
        Photos,
        { provide: AccessTokens, useValue: new AccessTokens(config.accessTokenKey) },
        { provide: APP_GUARD, useClass: LoginGuard }, // every address needs a login, unless it is @Public()
        { provide: CODE_SECRET, useValue: config.codeSecret },
        { provide: Mailer, useValue: mailer },
        { provide: Texter, useValue: texter },
        { provide: GOOGLE, useValue: { keys: config.google, returnTo: returnToApp(config), ...google } satisfies GoogleSettings },
        { provide: Eye, useValue: eye ?? new ModelEye() },
        { provide: Gateway, useValue: gateway },
        { provide: UPLOADS_FOLDER, useValue: config.uploadsFolder },
        { provide: SHOP_EMAIL, useValue: config.shopEmail },
      ],
    };
  }
}

/** Only our own files may run on the shop page, and no other website may show it inside its own page. */
const PAGE_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; " +
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-cache',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

/** Builds the server without starting it, so the tests use exactly the same one. */
export async function createApp(config: Config, test: Partial<Outside> = {}) {
  const texter = test.texter ?? (config.twilio ? new TwilioTexter(config.twilio) : config.production ? new NoTexter() : new TerminalTexter());
  // The practice page would let anyone order without paying, so it never runs on the real server.
  const gateway = test.gateway ?? (config.razorpay ? new Razorpay(config.razorpay) : config.production ? null : new PracticeGateway());
  const mailer = test.mailer ?? (config.smtp ? new SmtpMailer(config.smtp) : undefined);
  if (config.production && !mailer) {
    // The terminal stand-in writes codes in the log, where anyone who can read the log could use them.
    throw new Error('Fill in the SMTP settings for real emails before running in production.');
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(config, { mailer: mailer ?? new TerminalMailer(), texter, gateway, google: test.google, eye: test.eye }), {
    logger: ['error', 'warn', 'log'],
    abortOnError: false,
  });
  app.disable('x-powered-by'); // no need to tell strangers what the server is built with
  app.enableCors({ origin: config.webOrigins, maxAge: 600 });
  app.setGlobalPrefix('v1');
  mkdirSync(config.uploadsFolder, { recursive: true });
  for (const folder of [SAMPLE_PHOTOS, config.uploadsFolder]) {
    app.useStaticAssets(folder, { prefix: `/v1${PHOTOS_PATH}`, index: false, maxAge: '1d' });
  }
  // The shop page itself holds no secrets: everything it shows comes from /v1/admin, which needs a staff login.
  app.useStaticAssets(join(import.meta.dirname, '../admin'), {
    prefix: '/admin',
    setHeaders: (response) => response.setHeaders(new Map(Object.entries(PAGE_HEADERS))),
  });
  app.useGlobalFilters(new ErrorsFilter());
  app.enableShutdownHooks();
  return app;
}
