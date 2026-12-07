import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { seedAdmin } from './admin.seed.js';
import { seedSubjects } from './subjects.seed.js';
import { seedUatData } from './uat.seed.js';
import logger from '../utils/logger.js';

export async function runSeeds({ mode = process.env.SEED_ENV || 'production' } = {}) {
  if (process.env.NODE_ENV === 'production' && mode !== 'production') {
    throw new Error(`Refusing to run '${mode}' seed when NODE_ENV=production`);
  }

  const adminSummary = await seedAdmin();
  logger.info('Admin seed complete', adminSummary);

  const subjectSummary = await seedSubjects();
  logger.info('Subjects seed complete', subjectSummary);

  let uatSummary = null;
  if (mode === 'uat') {
    uatSummary = await seedUatData();
    logger.info('UAT seed complete', uatSummary);
  }

  return { mode, adminSummary, subjectSummary, uatSummary };
}

async function runCli() {
  const mongoUri =
    process.env.MONGO_URI || 'mongodb://localhost:27017/capacity_connect?replicaSet=rs0';

  await mongoose.connect(mongoUri);
  try {
    await runSeeds();
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(async err => {
    logger.error('Seed failed', { error: err.message });
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
