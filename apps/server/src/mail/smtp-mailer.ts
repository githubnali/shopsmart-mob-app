import { Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';

import { ApiError } from '../common/api-error.js';
import { type Mail, Mailer } from './mailer.js';

/** The email account the server sends from. Every email company gives these details. */
export type Smtp = { host: string; port: number; user?: string; password?: string; from: string };

/** Sends real emails. */
export class SmtpMailer extends Mailer {
  private readonly logger = new Logger('Email');
  private readonly transport: Transporter;

  constructor(private readonly smtp: Smtp) {
    super();
    const { host, port, user, password } = smtp;
    const thisComputer = host === 'localhost' || host === '127.0.0.1';
    this.transport = createTransport({
      host,
      port,
      secure: port === 465,
      // Never send the password or a code over a connection that others can read.
      requireTLS: !thisComputer,
      auth: user ? { user, pass: password } : undefined,
      // Together less than the 15 seconds that the app waits for an answer.
      connectionTimeout: 5000,
      greetingTimeout: 4000,
      socketTimeout: 5000,
    });
  }

  async send(mail: Mail) {
    try {
      await this.deliver(mail);
    } catch (error) {
      // The reason is for us. It never contains the code.
      this.logger.error(`An email could not be sent: ${error instanceof Error ? error.message : error}`);
      throw new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'We could not send the email. Please try again in a minute.');
    }
  }

  /** Like send, but gives the real reason when it fails. */
  async deliver({ to, subject, text }: Mail) {
    await this.transport.sendMail({
      from: { name: 'Shopsmart', address: this.smtp.from },
      // As an object, so that an address with a comma cannot become two addresses.
      to: { name: '', address: to },
      subject,
      text,
    });
  }
}
