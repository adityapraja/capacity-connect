import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { Attempt } from '../modules/attempts/attempt.model.js';
import { Question } from '../modules/questions/question.model.js';
import { Certificate } from '../modules/certificates/certificate.model.js';
import { Enrollment } from '../modules/enrollments/enrollment.model.js';
import logger from '../utils/logger.js';

export const PHASE5_INDEX_SPECS = [
  {
    model: Attempt,
    name: 'attempts',
    indexes: [{ key: { questionnaire: 1, status: 1, submittedAt: -1 }, options: {} }],
  },
  {
    model: Question,
    name: 'questions',
    indexes: [{ key: { questionnaire: 1, _id: 1 }, options: {} }],
  },
  {
    model: Enrollment,
    name: 'enrollments',
    indexes: [{ key: { course: 1, status: 1, enrolledAt: -1 }, options: {} }],
  },
];

/**
 * Ensures all Phase 5 compound indexes and schema indexes exist on M2 collections.
 */
export async function ensurePhase5Indexes() {
  const results = [];

  for (const spec of PHASE5_INDEX_SPECS) {
    await spec.model.createIndexes();
    for (const idx of spec.indexes) {
      const indexName = await spec.model.collection.createIndex(idx.key, idx.options);
      results.push({ collection: spec.name, indexName, key: idx.key });
    }
  }

  await Certificate.createIndexes();
  results.push({ collection: 'certificates', indexName: 'schema_indexes', key: null });

  return results;
}

async function runCli() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is required');
  }

  await mongoose.connect(mongoUri);
  try {
    const created = await ensurePhase5Indexes();
    logger.info('Phase 5 indexes verified/created', { count: created.length, created });
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(err => {
    logger.error('Failed to create Phase 5 indexes', { error: err.message });
    process.exit(1);
  });
}
