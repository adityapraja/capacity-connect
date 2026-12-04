import { createWorker } from './queue.js';

export const certificateJobs = {
  generateCertificate: async (job) => {
    // Phase 4B: generate PDF, upload, notify trainee
    return { stub: true };
  },
};

createWorker('certificates', async (job) => {
  const { generateCertificate } = certificateJobs;
  switch (job.name) {
    case 'generateCertificate':
      return generateCertificate(job);
    default:
      throw new Error(`Unknown certificate job: ${job.name}`);
  }
});