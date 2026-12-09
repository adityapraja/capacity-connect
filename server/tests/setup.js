import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.NODE_ENV ||= 'test';
process.env.MONGO_URI = 'mongodb://localhost:27017/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-chars-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-chars-long';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.SEED_ADMIN_EMAIL = 'admin@capacity-connect.local';
process.env.SEED_ADMIN_PASSWORD = 'ChangeMe123!';
process.env.SEED_UAT_PASSWORD = 'Password1!';

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({
    instance: { dbName: 'capacity_connect_test' },
    replSet: { count: 1, name: 'rs0' },
  });
  const uri = mongod.getUri();
  process.env.MONGO_URI = uri;
  await mongoose.connect(uri, { retryWrites: false });
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

// Only clean test-generated collections, preserve reference data (courses, subjects, users)
const COLLECTIONS_TO_CLEAN = [
  // 'enrollments', // Preserved for test isolation - tests create their own enrollments
  // 'questions', // Preserved for test isolation - tests create their own questions in beforeAll
  'attempts',
  'certificates',
  'counters',
  'feedback',
  'competencies',
  'library_items',
  'announcements',
  'audit_logs',
  'notifications',
  'refresh_tokens',
  'password_reset_tokens',
  'email_verification_tokens',
  'profiles',
  'users',
];

afterEach(async () => {
  for (const name of COLLECTIONS_TO_CLEAN) {
    const collection = mongoose.connection.collections[name];
    if (collection) {
      await collection.deleteMany({});
    }
  }
  // Reset denormalized counters on courses
  await mongoose.connection.collections.courses?.updateMany({}, { $set: { enrolledCount: 0 } });
});
