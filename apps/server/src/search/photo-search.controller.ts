import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';

import { checkJpeg, readBody } from '../admin/photos.js';
import { PhotoSearchService } from './photo-search.service.js';

/** POST /v1/search/photo. The body is a JPEG written as base64 text, because every phone can send text. */
@Controller('search')
export class PhotoSearchController {
  constructor(private readonly photos: PhotoSearchService) {}

  @Post('photo')
  @HttpCode(200)
  async search(@Req() request: Request) {
    const text = await readBody(request);
    return { items: await this.photos.search(checkJpeg(Buffer.from(text.toString('latin1'), 'base64'))) };
  }
}
