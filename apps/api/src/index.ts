import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { prisma } from './db';
import { startScheduler } from './jobs';

import authRoutes from './auth';
import householdRoutes from './households';
import inventoryRoutes from './inventory';
import listRoutes from './list';
import recipeRoutes from './recipes';
import priceRoutes from './prices';
import suggestRoutes from './suggestions';
import importRoutes from './import';

async function bootstrap() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  // health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'smart-grocery-api', ts: new Date().toISOString() });
  });

  app.use('/auth', authRoutes);
  app.use('/households', householdRoutes);
  app.use('/inventory', inventoryRoutes);
  app.use('/list', listRoutes);
  app.use('/recipes', recipeRoutes);
  app.use('/prices', priceRoutes);
  app.use('/suggest', suggestRoutes);
  app.use('/import', importRoutes);

  // JSON 404 for any unmatched path (no catch-all wildcard route is used).
  app.use((_req: express.Request, res: express.Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Final error handler.
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[api] error', err);
    res.status(500).json({ error: 'Internal Server Error' });
  });

  startScheduler();

  app.listen(config.port, () => {
    console.log(`[api] Smart Grocery API listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((e) => {
  console.error('Failed to bootstrap API', e);
  process.exit(1);
});
