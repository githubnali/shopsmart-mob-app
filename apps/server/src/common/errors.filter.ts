import { randomUUID } from 'node:crypto';

import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

import { ApiError } from './api-error.js';

const codes: Record<number, string> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'STATE_CONFLICT',
  429: 'RATE_LIMITED',
  503: 'UPSTREAM_UNAVAILABLE',
};

/** Gives every error the same shape (docs/04-api-design.md §2), and never shows inner details to the app. */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost) {
    const requestId = randomUUID();
    const expected = error instanceof HttpException;
    const status = expected ? error.getStatus() : 500;

    // The app gets only the requestId. Search for it in the log to find what really happened.
    if (!expected) this.logger.error(requestId, error instanceof Error ? error.stack : String(error));

    const response = host.switchToHttp().getResponse<Response>();
    const details = error instanceof ApiError ? error.details : undefined;
    if (typeof details?.retryAfterSec === 'number') response.setHeader('Retry-After', details.retryAfterSec);

    response.status(status).json({
      error: {
        code: error instanceof ApiError ? error.code : (codes[status] ?? (status < 500 ? 'BAD_REQUEST' : 'INTERNAL')),
        message: expected ? error.message : 'Something went wrong. Please try again.',
        details,
        requestId,
      },
    });
  }
}
