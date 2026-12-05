import { announcementService } from '../modules/announcements/index.js';
import { emailService, notificationService } from '../modules/notifications/index.js';
import { createWorker, queues } from './queue.js';

export function registerNotificationQueueDispatcher() {
  emailService.setEmailQueueDispatcher((jobName, payload) =>
    queues.notifications.add(jobName, payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
    })
  );
}

export const notificationJobs = {
  sendNotification: async job => {
    const { userId, userIds, payload, template, to, data } = job?.data || {};
    if (template && to) {
      const rendered = emailService.renderEmailTemplate(template, data);
      await emailService.sendMail({ to, ...rendered });
      return { deliveredEmail: true, template };
    }
    if (Array.isArray(userIds) && userIds.length) {
      const created = await notificationService.notifyMany(userIds, payload);
      return { deliveredCount: created.length };
    }
    if (userId) {
      const created = await notificationService.notify(userId, payload);
      return { delivered: Boolean(created) };
    }
    return { skipped: true };
  },
  publishAnnouncements: async _job => {
    return announcementService.publishDueAnnouncements();
  },
};

export function startNotificationWorker() {
  registerNotificationQueueDispatcher();
  return createWorker('notifications', async job => {
    const { sendNotification, publishAnnouncements } = notificationJobs;
    switch (job.name) {
      case 'sendEmail':
      case 'sendNotification':
        return sendNotification(job);
      case 'publishAnnouncements':
        return publishAnnouncements(job);
      default:
        throw new Error(`Unknown notification job: ${job.name}`);
    }
  });
}

if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_QUEUE_WORKERS === 'true') {
  startNotificationWorker();
}
