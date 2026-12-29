import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import { AccountService, type DeleteAccount, deleteSchema } from './account.service.js';
import {
  type Confirm,
  confirmSchema,
  emailSchema,
  nameSchema,
  type NewEmail,
  type NewPhone,
  phoneSchema,
  type RecoveryDetails,
  recoveryIdSchema,
  recoveryNameSchema,
  recoverySchema,
} from './profile.schema.js';
import { ProfileService } from './profile.service.js';

/**
 * The addresses under /v1/me: for the person who is logged in.
 * The id always comes from the token, never from the request, so nobody can reach someone else's details.
 */
@Controller('me')
export class MeController {
  constructor(
    private readonly account: AccountService,
    private readonly profile: ProfileService,
  ) {}

  @Get()
  me(@CurrentLogin() { userId }: Login) {
    return this.profile.read(userId);
  }

  @Patch()
  rename(@CurrentLogin() { userId }: Login, @Body(new Validate(nameSchema)) { fullName }: { fullName: string }) {
    return this.profile.rename(userId, fullName);
  }

  /** These three send a code. Nothing changes until it is entered, see "confirm". */
  @Post('email')
  @HttpCode(202)
  askEmail(@CurrentLogin() { userId }: Login, @Body(new Validate(emailSchema)) details: NewEmail) {
    return this.profile.askEmail(userId, details);
  }

  @Post('phone')
  @HttpCode(202)
  askPhone(@CurrentLogin() { userId }: Login, @Body(new Validate(phoneSchema)) details: NewPhone) {
    return this.profile.askPhone(userId, details);
  }

  @Post('recovery-phones')
  @HttpCode(202)
  askRecoveryPhone(@CurrentLogin() { userId }: Login, @Body(new Validate(recoverySchema)) details: RecoveryDetails) {
    return this.profile.askRecoveryPhone(userId, details);
  }

  @Post('confirm')
  @HttpCode(200)
  confirm(@CurrentLogin() { userId }: Login, @Body(new Validate(confirmSchema)) details: Confirm) {
    return this.profile.confirm(userId, details);
  }

  @Patch('recovery-phones/:id')
  renameRecoveryPhone(
    @CurrentLogin() { userId }: Login,
    @Param('id', new Validate(recoveryIdSchema)) id: string,
    @Body(new Validate(recoveryNameSchema)) { name }: { name: string },
  ) {
    return this.profile.renameRecoveryPhone(userId, id, name);
  }

  @Delete('recovery-phones/:id')
  removeRecoveryPhone(@CurrentLogin() { userId }: Login, @Param('id', new Validate(recoveryIdSchema)) id: string) {
    return this.profile.removeRecoveryPhone(userId, id);
  }

  @Delete()
  @HttpCode(204)
  delete(@CurrentLogin() login: Login, @Body(new Validate(deleteSchema)) details: DeleteAccount) {
    return this.account.delete(login, details);
  }
}
