import { Controller, Get } from '@nestjs/common';

import { Public } from '../auth/login.guard.js';
import { CatalogService } from './catalog.service.js';

/** GET /v1/categories and /v1/products. Everyone may look around the shop, so no login is needed. */
@Public()
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  categories() {
    return this.catalog.categories();
  }

  @Get('products')
  products() {
    return this.catalog.products();
  }
}
