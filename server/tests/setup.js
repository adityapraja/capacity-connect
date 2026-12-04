import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.NODE_ENV ||= 'test';
process.env.MONGO_URI ||= 'mongodb://127.0.0.1:27017/capacity_connect_test';
process.env.JWT_ACCESS_SECRET ||= 'test-access-secret-key-minimum-32-chars';
process.env.JWT_REFRESH_SECRET ||= 'test-refresh-secret-key-minimum-32-chars';
process.env.CLIENT_URL ||= 'http://localhost:5173';

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { dbName: 'capacity_connect_test' } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});
