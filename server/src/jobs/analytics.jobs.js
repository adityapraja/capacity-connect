import { analyticsService } from '../modules/analytics/index.js';
import { createWorker } from './queue.js';

export const analyticsJobs = {
  nightlySnapshot: async job => {
    const targetDate = job?.data?.date ? new Date(job.data.date) : new Date();
    return analyticsService.computeAndSaveSnapshot(targetDate);
  },
  reconcileCounters: async _job => {
    // Phase 5: recompute denormalized fields (enrolledCount, avgRating, etc.)
    return { stub: true };
  },
};

export function startAnalyticsWorker() {
  return createWorker('analytics', async job => {
    const { nightlySnapshot, reconcileCounters } = analyticsJobs;
    switch (job.name) {
      case 'nightlySnapshot':
        return nightlySnapshot(job);
      case 'reconcileCounters':
        return reconcileCounters(job);
      default:
        throw new Error(`Unknown analytics job: ${job.name}`);
    }
  });
}

if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_QUEUE_WORKERS === 'true') {
  startAnalyticsWorker();
}
