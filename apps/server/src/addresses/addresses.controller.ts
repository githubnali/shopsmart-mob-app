import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { Validate } from '../common/validate.pipe.js';
import { type AddressDetails, addressIdSchema, addressSchema } from './address.schema.js';
import { AddressesService } from './addresses.service.js';

/** The addresses under /v1/addresses: where the person who is logged in wants their orders. */
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  read(@CurrentLogin() { userId }: Login) {
    return this.addresses.read(userId);
  }

  @Post()
  add(@CurrentLogin() { userId }: Login, @Body(new Validate(addressSchema)) details: AddressDetails) {
    return this.addresses.add(userId, details);
  }

  @Put(':id')
  edit(
    @CurrentLogin() { userId }: Login,
    @Param('id', new Validate(addressIdSchema)) id: string,
    @Body(new Validate(addressSchema)) details: AddressDetails,
  ) {
    return this.addresses.edit(userId, id, details);
  }

  @Post(':id/select')
  @HttpCode(200)
  select(@CurrentLogin() { userId }: Login, @Param('id', new Validate(addressIdSchema)) id: string) {
    return this.addresses.select(userId, id);
  }

  @Delete(':id')
  remove(@CurrentLogin() { userId }: Login, @Param('id', new Validate(addressIdSchema)) id: string) {
    return this.addresses.remove(userId, id);
  }
}
