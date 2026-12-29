import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { z } from 'zod';

import type { Login } from '../auth/access-tokens.js';
import { CurrentLogin } from '../auth/login.guard.js';
import { slugSchema } from '../catalog/slug.schema.js';
import { Validate } from '../common/validate.pipe.js';
import { ReviewsService } from './reviews.service.js';

const reviewSchema = z.object({
  stars: z.int('Choose 1 to 5 stars').min(1, 'Choose 1 to 5 stars').max(5, 'Choose 1 to 5 stars'),
  text: z
    .string()
    .transform((value) => value.replace(/\r\n?/g, '\n').trim())
    .refine((value) => value.length <= 500, 'Use at most 500 characters')
    .refine((value) => !/[^\P{Cc}\n]/u.test(value), 'Your review has invisible characters. Please type it again')
    .default(''),
});
export type ReviewDetails = z.infer<typeof reviewSchema>;

/** The addresses under /v1/products/{slug}/reviews. */
@Controller('products/:slug/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  read(@CurrentLogin() { userId }: Login, @Param('slug', new Validate(slugSchema)) slug: string) {
    return this.reviews.read(userId, slug);
  }

  @Put()
  save(
    @CurrentLogin() { userId }: Login,
    @Param('slug', new Validate(slugSchema)) slug: string,
    @Body(new Validate(reviewSchema)) details: ReviewDetails,
  ) {
    return this.reviews.save(userId, slug, details);
  }

  @Delete()
  remove(@CurrentLogin() { userId }: Login, @Param('slug', new Validate(slugSchema)) slug: string) {
    return this.reviews.remove(userId, slug);
  }
}
