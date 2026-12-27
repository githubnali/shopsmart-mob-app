import type { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

import { ApiError } from './api-error.js';

/** Checks what the app sent before any other code sees it. Only the fields in the schema get through. */
export class Validate<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;

    const fields = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      rule: issue.code,
      message: issue.message,
    }));
    throw new ApiError(400, 'VALIDATION_FAILED', 'Please check the details you entered.', { fields });
  }
}
