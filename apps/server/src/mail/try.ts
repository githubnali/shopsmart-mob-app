import { loadEnvFile, readConfig } from '../config.js';
import { SmtpMailer } from './smtp-mailer.js';

/** Sends one test email, to check the settings in .env: npm run mail:test -- name@example.com */
loadEnvFile();
const to = process.argv[2];
const { smtp } = readConfig();

if (!to) {
  console.error('Say where to send it: npm run mail:test -- name@example.com');
  process.exitCode = 1;
} else if (!smtp) {
  console.error('There is no email account yet. Fill in the SMTP settings in the .env file first.');
  process.exitCode = 1;
} else {
  try {
    const text = 'It works! Shopsmart can send real emails now.';
    await new SmtpMailer(smtp).deliver({ to, subject: 'Shopsmart test email', text });
    console.log(`Sent to ${to}. Look in the inbox, and also in the spam folder.`);
  } catch (error) {
    console.error(`It was not sent. The email company said: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}
