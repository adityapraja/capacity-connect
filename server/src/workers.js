import 'dotenv/config';
import { queues } from './jobs/queue.js';
import { assessmentJobs } from './jobs/assessment.jobs.js';
import { attemptJobs } from './jobs/attempt.jobs.js';
import { analyticsJobs } from './jobs/analytics.jobs.js';
import { notificationJobs } from './jobs/notification.jobs.js';
import { certificateJobs } from './jobs/certificate.jobs.js';
import logger from './utils/logger.js';
import { trackJobExecution } from './config/sentry.js';

const JOB_SCHEDULES = {
  // Run every 5 minutes to check for expired questionnaires
  autoCloseQuestionnaires: {
    name: 'autoCloseQuestionnaires',
    queue: 'assessment',
    repeat: { pattern: '*/5 * * * *' }, // Every 5 minutes
  },
  // Run every minute to auto-submit expired attempts
  autoSubmitExpired: {
    name: 'autoSubmitExpired',
    queue: 'attempts',
    repeat: { pattern: '* * * * *' }, // Every minute
  },
  // Run every hour at minute 5 to send deadline reminders
  deadlineReminder: {
    name: 'deadlineReminder',
    queue: 'assessment',
    repeat: { pattern: '5 * * * *' }, // Every hour at minute 5
    data: { hours: [24, 1] },
  },
  // Run daily at 2 AM for analytics snapshot
  nightlySnapshot: {
    name: 'nightlySnapshot',
    queue: 'analytics',
    repeat: { pattern: '0 2 * * *' }, // Daily at 2 AM
  },
  // Run daily at 2:30 AM to reconcile denormalized course/questionnaire counters
  reconcileCounters: {
    name: 'reconcileCounters',
    queue: 'analytics',
    repeat: { pattern: '30 2 * * *' }, // Daily at 2:30 AM
  },
};

async function addRepeatableJobs() {
  for (const [key, config] of Object.entries(JOB_SCHEDULES)) {
    try {
      const queue = queues[config.queue];
      if (!queue) {
        logger.warn(`Queue ${config.queue} not found for job ${key}`);
        continue;
      }

      // Remove existing repeatable jobs with the same name to avoid duplicates
      const existing = await queue.getRepeatableJobs();
      for (const job of existing) {
        if (job.name === config.name) {
          await queue.removeRepeatableByKey(job.key);
          logger.info(`Removed existing repeatable job: ${config.name}`);
        }
      }

      // Add the repeatable job
      await queue.add(config.name, config.data || {}, {
        repeat: config.repeat,
        removeOnComplete: 100,
        removeOnFail: 50,
      });

      logger.info(`Scheduled repeatable job: ${config.name} on ${config.queue} queue`);
    } catch (err) {
      logger.error(`Failed to schedule job ${key}:`, err);
    }
  }
}

async function startWorkers() {
  logger.info('Starting job workers...');

  // Start workers
  const workers = [];

  // Assessment worker
  const { createWorker } = await import('./jobs/queue.js');
  workers.push(
    createWorker('assessment', async job => {
      const { autoCloseQuestionnaires, autoSubmitAttempts, deadlineReminder } = assessmentJobs;
      switch (job.name) {
        case 'autoCloseQuestionnaires':
          return trackJobExecution('autoCloseQuestionnaires', () => autoCloseQuestionnaires(job));
        case 'autoSubmitAttempts':
          return trackJobExecution('autoSubmitAttempts', () => autoSubmitAttempts(job));
        case 'deadlineReminder':
          return trackJobExecution('deadlineReminder', () => deadlineReminder(job));
        default:
          throw new Error(`Unknown assessment job: ${job.name}`);
      }
    })
  );

  // Attempts worker
  workers.push(
    createWorker('attempts', async job => {
      const { autoSubmitExpired, deadlineReminder } = attemptJobs;
      switch (job.name) {
        case 'autoSubmitExpired':
          return trackJobExecution('autoSubmitExpired', () => autoSubmitExpired(job));
        case 'deadlineReminder':
          return trackJobExecution('deadlineReminder', () => deadlineReminder(job));
        default:
          throw new Error(`Unknown attempt job: ${job.name}`);
      }
    })
  );

  // Analytics worker
  workers.push(
    createWorker('analytics', async job => {
      const { nightlySnapshot, reconcileCounters } = analyticsJobs;
      switch (job.name) {
        case 'nightlySnapshot':
          return trackJobExecution('nightlySnapshot', () => nightlySnapshot(job));
        case 'reconcileCounters':
          return trackJobExecution('reconcileCounters', () => reconcileCounters(job));
        default:
          throw new Error(`Unknown analytics job: ${job.name}`);
      }
    })
  );

  // Notifications worker
  workers.push(
    createWorker('notifications', async job => {
      const { sendNotification, sendBulkNotifications } = notificationJobs;
      switch (job.name) {
        case 'sendNotification':
          return trackJobExecution('sendNotification', () => sendNotification(job));
        case 'sendBulkNotifications':
          return trackJobExecution('sendBulkNotifications', () => sendBulkNotifications(job));
        default:
          throw new Error(`Unknown notification job: ${job.name}`);
      }
    })
  );

  // Certificates worker
  workers.push(
    createWorker('certificates', async job => {
      const { generatePdf, generateCertificate, sendCertificate } = certificateJobs;
      switch (job.name) {
        case 'generatePdf':
          return trackJobExecution('generatePdf', () => generatePdf(job));
        case 'generateCertificate':
          return trackJobExecution('generateCertificate', () => generateCertificate(job));
        case 'sendCertificate':
          return trackJobExecution('sendCertificate', () => sendCertificate(job));
        default:
          throw new Error(`Unknown certificate job: ${job.name}`);
      }
    })
  );

  // Schedule repeatable jobs
  await addRepeatableJobs();

  logger.info('All job workers started and scheduled');

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down job workers...');
    await Promise.all(workers.map(w => w.close()));
    logger.info('Job workers shut down complete');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Start if this is the main module
startWorkers().catch(err => {
  logger.error('Failed to start job workers:', err);
  process.exit(1);
});

export { addRepeatableJobs, startWorkers };
