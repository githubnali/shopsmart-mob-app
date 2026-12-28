import { Logger } from '@nestjs/common';

import { ApiError } from '../common/api-error.js';

export type Sms = { to: string; text: string };

/** Sends text messages. When you choose an SMS company, add a class here that calls it, and use it in app.ts. */
export abstract class Texter {
  abstract send(sms: Sms): Promise<void>;
}

/** Used until there is an SMS company: writes the message in the terminal instead of sending it. */
export class TerminalTexter extends Texter {
  private readonly logger = new Logger('SMS (not really sent)');

  async send({ to, text }: Sms) {
    this.logger.log(`To: ${to} | ${text}`);
  }
}

/** On the real server a code must never be in the log. Without an SMS company, numbers cannot be proven there. */
export class NoTexter extends Texter {
  async send() {
    throw new ApiError(503, 'SMS_NOT_AVAILABLE', 'We cannot send text messages yet. Please try again later.');
  }
}
