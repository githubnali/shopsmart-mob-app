import { type DynamicModule, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';

/** A few open connections to PostgreSQL, shared by all requests. */
@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  static connect(databaseUrl: string): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      providers: [{ provide: Pool, useFactory: () => createPool(databaseUrl) }],
      exports: [Pool],
    };
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

function createPool(connectionString: string) {
  const pool = new Pool({ connectionString, max: 10, connectionTimeoutMillis: 3000, query_timeout: 10_000 });
  // Without this, losing an unused connection would stop the whole server.
  pool.on('error', (error) => new Logger('Database').error(error.message));
  return pool;
}
