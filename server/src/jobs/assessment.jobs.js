import { createWorker } from './queue.js';

export const assessmentJobs = {
  autoCloseQuestionnaires: async (job) => {
    // Phase 4A: find published questionnaires past deadline, set status=closed
    return { stub: true, processed: 0 };
  },
  autoSubmitAttempts: async (job) => {
    // Phase 4A: find in_progress attempts past expiresAt, auto-submit
    return { stub: true, processed: 0 };
  },
  deadlineReminder: async (job) => {
    // Phase 4B: notify trainees 24h/1h before deadline
    return { stub: true, processed: 0 };
  },
};

createWorker('assessment', async (job) => {
  const { autoCloseQuestionnaires, autoSubmitAttempts, deadlineReminder } = assessmentJobs;
  switch (job.name) {
    case 'autoCloseQuestionnaires':
      return autoCloseQuestionnaires(job);
    case 'autoSubmitAttempts':
      return autoSubmitAttempts(job);
    case 'deadlineReminder':
      return deadlineReminder(job);
    default:
      throw new Error(`Unknown assessment job: ${job.name}`);
  }
});