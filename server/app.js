// Application layer: wires the HTTP API to the services. Exported separately from
// index.js so automated tests can run the real app against an in-memory database.
import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachUser } from './middleware/auth.js';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import customerRoutes from './routes/customer.js';
import driverRoutes from './routes/driver.js';
import adminRoutes from './routes/admin.js';

const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, '..', 'dist');

export function createApp(db, { serveClient = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    next();
  });

  const api = express.Router();
  api.use(attachUser(db));
  api.get('/health', (_req, res) => res.json({ ok: true }));
  api.use('/', publicRoutes(db));
  api.use('/auth', authRoutes(db));
  api.use('/', customerRoutes(db));
  api.use('/driver', driverRoutes(db));
  api.use('/admin', adminRoutes(db));
  api.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'No such API endpoint' }));
  app.use('/api', api);

  // Serve the built React app (npm run build) and let the client router handle deep links.
  if (serveClient && existsSync(DIST)) {
    // Files in /assets have a content hash in their name (see vite.config.js), so browsers may cache them for a year.
    app.use('/assets', express.static(join(DIST, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(DIST));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(join(DIST, 'index.html')) : next()));
  }

  // Error handler: expected errors become JSON; unexpected ones never leak internals (NFR-05).
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'Malformed JSON body' });
    if (err.status && err.code) {
      return res.status(err.status).json({ error: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) });
    }
    console.error(err);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong. Please try again.' });
  });

  return app;
}
