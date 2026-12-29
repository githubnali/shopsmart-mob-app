import { Logger } from '@nestjs/common';

import { createApp } from './app.js';
import { loadEnvFile, readConfig } from './config.js';
import { EmailSender } from './orders/email-sender.js';
import { PaymentsWorker } from './payments/payments-worker.js';
import { PhotoSearchService } from './search/photo-search.service.js';

loadEnvFile();
const config = readConfig();
const app = await createApp(config);
await app.listen(config.port, config.host);
app.get(EmailSender).start();
app.get(PaymentsWorker).start();
void app.get(PhotoSearchService).prepare();
new Logger('Server').log(`Ready. Open http://localhost:${config.port}/v1/health`);
