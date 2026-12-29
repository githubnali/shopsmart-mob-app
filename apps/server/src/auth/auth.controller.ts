import { Body, Controller, Get, HttpCode, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

import { Validate } from '../common/validate.pipe.js';
import type { Login } from './access-tokens.js';
import { AuthService } from './auth.service.js';
import { type Resend, resendSchema, type Verify, verifySchema } from './code.schema.js';
import { CodesService } from './codes.service.js';
import { GoogleService } from './google.service.js';
import { CurrentLogin, Public } from './login.guard.js';
import { type GoogleFinish, googleFinishSchema, googleStartSchema, type LoginDetails, loginSchema, type Refresh, refreshSchema } from './login.schema.js';
import { LoginService } from './login.service.js';
import { type Forgot, forgotSchema, type Reset, resetSchema } from './password.schema.js';
import { PasswordService } from './password.service.js';
import { PhoneLoginService } from './phone-login.service.js';
import { SessionsService } from './sessions.service.js';
import { phoneSchema, type SignUp, signUpSchema } from './signup.schema.js';

/** The addresses under /v1/auth. Each one checks what was sent and hands it to a service. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly codes: CodesService,
    private readonly login: LoginService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
    private readonly phones: PhoneLoginService,
    private readonly google: GoogleService,
  ) {}

  @Public()
  @Post('signup')
  signUp(@Body(new Validate(signUpSchema)) details: SignUp) {
    return this.auth.signUp(details);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  verify(@Body(new Validate(verifySchema)) { challengeId, code, device }: Verify) {
    return this.auth.verifyCode(challengeId, code, device);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  logIn(@Body(new Validate(loginSchema)) details: LoginDetails) {
    return this.login.logIn(details);
  }

  /** Sends a code. It goes back to otp/verify, which logs in, or gives a phoneToken for signing up. */
  @Public()
  @Post('phone')
  @HttpCode(202)
  startPhone(@Body(new Validate(phoneSchema)) { phone }: { phone: string }) {
    return this.phones.start(phone);
  }

  @Public()
  @Post('google/start')
  @HttpCode(200)
  startGoogle(@Body(new Validate(googleStartSchema)) { returnTo }: { returnTo: string }) {
    return this.google.start(returnTo);
  }

  /** Google sends the browser here. */
  @Public()
  @Get('google/callback')
  async googleCallback(@Query('state') state: unknown, @Query('code') code: unknown, @Res() response: Response) {
    const address = await this.google.callback(state, code);
    response.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    if (address) response.redirect(302, address);
    else response.status(400).type('text').send('This login has expired. Go back to the Shopsmart app and try again.');
  }

  @Public()
  @Post('google/finish')
  @HttpCode(200)
  finishGoogle(@Body(new Validate(googleFinishSchema)) { secret, code, device }: GoogleFinish) {
    return this.google.finish(secret, code, device);
  }

  @Public()
  @Post('otp/resend')
  @HttpCode(200)
  resend(@Body(new Validate(resendSchema)) { challengeId }: Resend) {
    return this.codes.resend(challengeId);
  }

  /** Public, because the access token has usually expired by now. The refresh token is the proof here. */
  @Public()
  @Post('token/refresh')
  @HttpCode(200)
  refresh(@Body(new Validate(refreshSchema)) { refreshToken }: Refresh) {
    return this.sessions.refresh(refreshToken);
  }

  @Public()
  @Post('password/forgot')
  @HttpCode(202)
  forgotPassword(@Body(new Validate(forgotSchema)) { identifier }: Forgot) {
    return this.passwords.forgot(identifier);
  }

  @Public()
  @Post('password/reset')
  @HttpCode(204)
  resetPassword(@Body(new Validate(resetSchema)) details: Reset) {
    return this.passwords.reset(details);
  }

  @Post('logout')
  @HttpCode(204)
  logOut(@CurrentLogin() login: Login) {
    return this.sessions.logOut(login);
  }
}
