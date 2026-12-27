import { HttpException } from '@nestjs/common';

/** An error the app can act on. `code` is for the app, `message` is for the person. */
export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message, status);
  }
}
