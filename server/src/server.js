import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { env } from './config/env.js';
import logger from './utils/logger.js';

const PORT = env.PORT;
const MONGO_URI = env.MONGO_URI;

async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    logger.info('MongoDB connected');
  } catch (err) {
    logger.warn('MongoDB initial connection failed (will keep running)', { error: err.message });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Capacity Connect API listening on port ${PORT}`);
  });

  const shutdown = () => {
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
