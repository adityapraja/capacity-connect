import { createWorker } from './queue.js';
import { certificateService, Certificate } from '../modules/certificates/index.js';
import { notificationService } from '../modules/notifications/index.js';

export const certificateJobs = {
  generatePdf: async job => {
    const { enrollmentId } = job?.data || {};
    if (!enrollmentId) {
      throw new Error('enrollmentId is required for generatePdf job');
    }
    return certificateService.issueCertificate(enrollmentId);
  },

  generateCertificate: async job => {
    return certificateJobs.generatePdf(job);
  },

  sendCertificate: async job => {
    const { certificateId } = job?.data || {};
    if (!certificateId) {
      throw new Error('certificateId is required for sendCertificate job');
    }
    const cert = await Certificate.findById(certificateId).populate('course', 'title').lean();
    if (!cert) {
      return { sent: false, reason: 'Certificate not found' };
    }
    await notificationService.notify(cert.trainee, {
      type: 'certificate',
      title: 'Your Certificate is Ready',
      message: `Your certificate ${cert.certificateNo} for "${cert.course?.title || 'your course'}" is available to download.`,
      link: '/trainee/certificates',
      meta: {
        certificateId: String(cert._id),
        certificateNo: cert.certificateNo,
      },
    });
    return { sent: true, certificateId: String(cert._id) };
  },
};

if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_QUEUE_WORKERS === 'true') {
  createWorker('certificates', async job => {
    const { generatePdf, generateCertificate, sendCertificate } = certificateJobs;
    switch (job.name) {
      case 'generatePdf':
        return generatePdf(job);
      case 'generateCertificate':
        return generateCertificate(job);
      case 'sendCertificate':
        return sendCertificate(job);
      default:
        throw new Error(`Unknown certificate job: ${job.name}`);
    }
  });
}

export default certificateJobs;
