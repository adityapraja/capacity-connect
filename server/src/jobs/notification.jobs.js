import { createWorker } from './queue.js';

export const notificationJobs = {
  sendNotification: async (job) => {
    // Phase 3: send email/in-app notification
    return { stub: true };
  },
  publishAnnouncements: async (job) => {
    // Phase 3: publish scheduled announcements, expire old
    return { stub: true };
  },
};

createWorker('notifications', async (job) => {
  const { sendNotification, publishAnnouncements } = notificationJobs;
  switch (job.name) {
    case 'sendNotification':
      return sendNotification(job);
    case 'publishAnnouncements':
      return publishAnnouncements(job);
    default:
      throw new Error(`Unknown notification job: ${job.name}`);
  }
});