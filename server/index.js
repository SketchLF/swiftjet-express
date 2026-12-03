import { existsSync } from 'node:fs';
import { openDatabase, DEFAULT_DB_FILE } from './db/database.js';
import { seed, DEMO_PASSWORD } from './db/seed.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3000;

const firstRun = !existsSync(DEFAULT_DB_FILE);
const db = openDatabase(DEFAULT_DB_FILE);
if (firstRun) {
  seed(db);
  console.log(`Created ${DEFAULT_DB_FILE} with demo data (password for all demo accounts: ${DEMO_PASSWORD}).`);
}

createApp(db).listen(PORT, () => {
  console.log(`SwiftJet Express running at http://localhost:${PORT}`);
});
