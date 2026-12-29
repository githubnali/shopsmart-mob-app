import { writeFile } from 'node:fs/promises';

import { MODEL, MODEL_READY, openModel } from './eye.js';

/** "npm run photos:model": downloads the model for photo search, about 90 MB. Only needed once on each computer. */
console.log(`Downloading ${MODEL.name}. This can take a few minutes.`);
const look = await openModel(true);
await look(Buffer.alloc(224 * 224 * 3, 128), 224, 224); // does it work?
await writeFile(MODEL_READY, '');
console.log('Done. Photo search works now. If the server is running, it finds the model by itself.');
