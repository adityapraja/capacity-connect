import { announcementService } from '../modules/announcements/index.js';
import { createWorker } from './queue.js';

export const notificationJobs = {
  sendNotification: async _job => {
    // Phase 3: send email/in-app notification
    return { stub: true };
  },
  publishAnnouncements: async _job => {
    return announcementService.publishDueAnnouncements();
  },
};

createWorker('notifications', async job => {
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
