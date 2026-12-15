import { buildApp } from './app';
import { loadConfig } from './config';
import { createDb } from './db';
import { migrate } from './migrate';

const config = loadConfig();
const db = createDb(config.databaseUrl);
await migrate(config.databaseUrl);
const app = await buildApp(config, db, { logger: true });
await app.listen({ port: config.port, host: '0.0.0.0' });
