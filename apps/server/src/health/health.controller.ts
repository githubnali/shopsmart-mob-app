import { Controller, Get, Inject, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Pool } from 'pg';

import { Public } from '../auth/login.guard.js';

/** GET /v1/health: is the server running, and can it reach the database? */
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(@Inject(Pool) private readonly pool: Pool) {}

  @Get()
  async check() {
    try {
      await this.pool.query('SELECT 1');
    } catch (error) {
      this.logger.error(`Cannot reach the database: ${error instanceof Error ? error.message : error}`);
      throw new ServiceUnavailableException('The database cannot be reached.');
    }
    return { status: 'ok', database: 'ok' };
  }
}
