import { Logger } from '@nestjs/common';

export type Mail = { to: string; subject: string; text: string };

/** Sends emails. The rest of the server does not know, or care, which company delivers them. */
export abstract class Mailer {
  abstract send(mail: Mail): Promise<void>;
}

/** Used when .env has no email account: writes the email in the terminal instead of sending it. */
export class TerminalMailer extends Mailer {
  private readonly logger = new Logger('Email (not really sent)');

  async send({ to, subject, text }: Mail) {
    this.logger.log(`To: ${to} | ${subject} | ${text}`);
  }
}
