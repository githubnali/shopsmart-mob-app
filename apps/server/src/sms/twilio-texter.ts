import { Logger } from '@nestjs/common';

import { ApiError } from '../common/api-error.js';
import { type Sms, Texter } from './texter.js';

export type TwilioKeys = {
  accountId: string;
  token: string;
  /** The number or name it comes from, or the id of a "messaging service" (starts with MG). */
  from: string;
  /** Only the tests use another address. */
  address?: string;
};

/** Sends real text messages with twilio.com. */
export class TwilioTexter extends Texter {
  private readonly logger = new Logger('SMS');

  constructor(private readonly keys: TwilioKeys) {
    super();
  }

  async send({ to, text }: Sms) {
    const { accountId, token, from, address = 'https://api.twilio.com' } = this.keys;
    const problem = await fetch(`${address}/2010-04-01/Accounts/${encodeURIComponent(accountId)}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${accountId}:${token}`).toString('base64')}` },
      body: new URLSearchParams({ To: to, Body: text, [from.startsWith('MG') ? 'MessagingServiceSid' : 'From']: from }),
      signal: AbortSignal.timeout(10_000),
    }).then(
      // Only the number of the error: its text can contain the phone number.
      async (response) => (response.ok ? undefined : `error ${(await response.json().catch(() => ({}))).code ?? response.status}`),
      () => 'no answer',
    );
    if (!problem) return;
    this.logger.warn(`Twilio did not send a message: ${problem}`);
    throw new ApiError(503, 'SMS_NOT_AVAILABLE', 'We could not send the text message. Please try again later.');
  }
}
