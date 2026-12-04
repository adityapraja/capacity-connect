import 'dotenv/config';
import mongoose from 'mongoose';
import { seedAdmin } from './admin.seed.js';
import { seedSubjects } from './subjects.seed.js';

async function runSeeds() {
  const mongoUri =
    process.env.MONGO_URI || 'mongodb://localhost:27017/capacity_connect?replicaSet=rs0';

  await mongoose.connect(mongoUri);
  console.info('Connected to MongoDB for seeding');

  const adminSummary = await seedAdmin();
  console.info('Admin seed complete:', adminSummary);

  const subjectSummary = await seedSubjects();
  console.info('Subjects seed complete:', subjectSummary);

  await mongoose.disconnect();
  console.info('Disconnected from MongoDB');
}

runSeeds().catch(async err => {
  console.error('Seed failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
