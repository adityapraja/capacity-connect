import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { seedAdmin } from './admin.seed.js';
import { seedSubjects } from './subjects.seed.js';
import { seedUatData } from './uat.seed.js';
import logger from '../utils/logger.js';

if (process.env.NODE_ENV !== 'test') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  dotenv.config();
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
}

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
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is required');
  }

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
