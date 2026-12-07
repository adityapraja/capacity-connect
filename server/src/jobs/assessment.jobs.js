import { createWorker } from './queue.js';
import { Questionnaire } from '../modules/questionnaires/index.js';

export const assessmentJobs = {
  /**
   * autoCloseQuestionnaires - Find published questionnaires past deadline and set status=closed
   * Runs periodically to close expired questionnaires
   */
  autoCloseQuestionnaires: async _job => {
    const now = new Date();

    // Find published questionnaires where deadline has passed
    const expiredQuestionnaires = await Questionnaire.find({
      status: 'published',
      deadline: { $lt: now },
    }).lean();

    if (expiredQuestionnaires.length === 0) {
      return { processed: 0 };
    }

    const questionnaireIds = expiredQuestionnaires.map(q => q._id);

    // Update status to 'closed'
    await Questionnaire.updateMany(
      { _id: { $in: questionnaireIds } },
      { $set: { status: 'closed' } }
    );

    return { processed: questionnaireIds.length, questionnaireIds };
  },

  /**
   * autoSubmitAttempts - Find in_progress attempts past expiresAt and auto-submit
   * This is handled by attempt.jobs.js autoSubmitExpired job
   */
  autoSubmitAttempts: async _job => {
    // Delegate to attempt service job
    return { processed: 0, message: 'Handled by attempt.jobs.js autoSubmitExpired' };
  },

  /**
   * deadlineReminder - Notify trainees 24h/1h before questionnaire deadline
   * Runs periodically to send deadline notifications
   */
  deadlineReminder: async job => {
    const hours = job.data?.hours || [24, 1];
    const now = new Date();
    let totalNotified = 0;

    for (const hour of hours) {
      const targetTime = new Date(now.getTime() + hour * 60 * 60 * 1000);
      const windowStart = new Date(targetTime.getTime() - 5 * 60 * 1000); // 5 min window
      const windowEnd = new Date(targetTime.getTime() + 5 * 60 * 1000);

      // Find published questionnaires with deadline in this window
      const questionnaires = await Questionnaire.find({
        status: 'published',
        deadline: { $gte: windowStart, $lte: windowEnd },
      }).lean();

      if (questionnaires.length === 0) continue;

      // For each questionnaire, find enrolled trainees without attempts
      const { enrollmentService } = await import('../modules/enrollments/index.js');
      const { Attempt } = await import('../modules/attempts/index.js');
      const { notificationService } = await import('../modules/notifications/index.js');

      for (const questionnaire of questionnaires) {
        const enrollments = await enrollmentService.getParticipants(questionnaire.course, {
          status: 'enrolled',
        });

        const traineeIds = enrollments.items.map(e => e.trainee._id);

        // Check which trainees don't have attempts yet
        const attempts = await Attempt.find({
          questionnaire: questionnaire._id,
          trainee: { $in: traineeIds },
          status: { $in: ['in_progress', 'submitted', 'auto_submitted'] },
        }).distinct('trainee');

        const attemptedTraineeIds = new Set(attempts.map(a => a.toString()));
        const needsReminder = traineeIds.filter(id => !attemptedTraineeIds.has(id.toString()));

        if (needsReminder.length > 0) {
          await notificationService.notifyMany(needsReminder, {
            type: 'deadline',
            title: `Assessment deadline approaching (${hour}h)`,
            message: `"${questionnaire.title}" deadline is in ${hour} hour${hour > 1 ? 's' : ''}.`,
            link: '/trainee/assessments',
            meta: {
              questionnaireId: String(questionnaire._id),
              courseId: String(questionnaire.course),
              hoursUntilDeadline: hour,
            },
          });
          totalNotified += needsReminder.length;
        }
      }
    }

    return { processed: totalNotified };
  },
};

if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_QUEUE_WORKERS === 'true') {
  createWorker('assessment', async job => {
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
}

export default assessmentJobs;
