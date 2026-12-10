import { Queue, Worker } from 'bullmq';
import { env } from '../config/env.js';
import logger from '../utils/logger.js';

const connection = { url: env.REDIS_URL, maxRetriesPerRequest: null };
const isTestEnv = env.NODE_ENV === 'test' || process.env.NODE_ENV === 'test';

const noopQueue = {
  add: async () => ({ id: 'test-job' }),
  upsertJobScheduler: async () => ({ id: 'test-scheduler' }),
  close: async () => {},
};

export const queues = isTestEnv
  ? {
      assessment: noopQueue,
      certificates: noopQueue,
      notifications: noopQueue,
      analytics: noopQueue,
    }
  : {
      assessment: new Queue('assessment', { connection }),
      certificates: new Queue('certificates', { connection }),
      notifications: new Queue('notifications', { connection }),
      analytics: new Queue('analytics', { connection }),
    };

export const createWorker = (name, processor, options = {}) => {
  if (isTestEnv) {
    return { on: () => {}, close: async () => {} };
  }
  const worker = new Worker(name, processor, { connection, ...options });
  worker.on('completed', job => logger.debug(`Job ${job.id} completed`, { queue: name }));
  worker.on('failed', (job, err) =>
    logger.error(`Job ${job.id} failed`, { queue: name, error: err.message })
  );
  return worker;
};

export const shutdownQueues = async () => {
  await Promise.all(Object.values(queues).map(q => q.close()));
};
