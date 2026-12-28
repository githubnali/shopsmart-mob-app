import { Logger } from '@nestjs/common';

import { createApp } from './app.js';
import { loadEnvFile, readConfig } from './config.js';
import { EmailSender } from './orders/email-sender.js';

loadEnvFile();
const config = readConfig();
const app = await createApp(config);
await app.listen(config.port, config.host);
app.get(EmailSender).start();
new Logger('Server').log(`Ready. Open http://localhost:${config.port}/v1/health`);
