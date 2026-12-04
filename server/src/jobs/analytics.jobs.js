import { createWorker } from './queue.js';

export const analyticsJobs = {
  nightlySnapshot: async (job) => {
    // Phase 4A: pre-compute dashboard aggregates
    return { stub: true };
  },
  reconcileCounters: async (job) => {
    // Phase 5: recompute denormalized fields (enrolledCount, avgRating, etc.)
    return { stub: true };
  },
};

createWorker('analytics', async (job) => {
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