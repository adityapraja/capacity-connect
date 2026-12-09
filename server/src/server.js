import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { env } from './config/env.js';
import { seedAdmin } from './seeds/admin.seed.js';
import logger from './utils/logger.js';

const PORT = env.PORT;
const MONGO_URI = env.MONGO_URI;
const MONGO_RETRY_MS = 5000;

async function start() {
  let reconnectTimer = null;
  let shuttingDown = false;

  async function connectMongo() {
    if (shuttingDown || mongoose.connection.readyState === 1) return;
    try {
      await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: MONGO_RETRY_MS });
      logger.info('MongoDB connected');
      if (env.SEED_ADMIN_EMAIL && env.SEED_ADMIN_PASSWORD) {
        try {
          const adminSummary = await seedAdmin();
          logger.info('Admin seed verified', adminSummary);
        } catch (seedErr) {
          logger.warn('Admin seed skipped', { error: seedErr.message });
        }
      }
    } catch (err) {
      logger.warn('MongoDB connection failed, retrying in 5s', { error: err.message });
      if (!shuttingDown) {
        reconnectTimer = setTimeout(connectMongo, MONGO_RETRY_MS);
      }
    }
  }

  await connectMongo();

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Capacity Connect API listening on port ${PORT}`);
  });

  const shutdown = () => {
    shuttingDown = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    server.close(async () => {
      await mongoose.disconnect().catch(() => {});
      logger.info('Server shutdown complete');
      process.exit(0);
    });
    server.closeAllConnections?.();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
