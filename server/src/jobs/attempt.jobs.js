import { createWorker } from './queue.js';
import { attemptService } from '../modules/attempts/index.js';

export const attemptJobs = {
  autoSubmitExpired: async () => {
    const result = await attemptService.autoSubmitExpired();
    return { processed: result.processed };
  },

  deadlineReminder: async job => {
    const hours = job.data.hours || [24, 1];
    const results = await attemptService.getUpcomingDeadlines(hours);
    return { results };
  },
};

if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_QUEUE_WORKERS === 'true') {
  createWorker('attempts', async job => {
    const { autoSubmitExpired, deadlineReminder } = attemptJobs;
    switch (job.name) {
      case 'autoSubmitExpired':
        return autoSubmitExpired(job);
      case 'deadlineReminder':
        return deadlineReminder(job);
      default:
        throw new Error(`Unknown attempt job: ${job.name}`);
    }
  });
}

export default attemptJobs;
