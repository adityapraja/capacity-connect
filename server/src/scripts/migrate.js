import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import migrateConfig from '../../migrate-mongo-config.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../', migrateConfig.migrationsDir);

async function loadMigrationFiles(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const entries = await fs.readdir(migrationsDir);
  return entries.filter(f => f.endsWith('.js')).sort();
}

/**
 * Lightweight migrate-mongo-compatible runner using the `changelog` collection.
 */
export async function runMigrations(
  command = 'status',
  { db = mongoose.connection.db, migrationsDir = DEFAULT_MIGRATIONS_DIR } = {}
) {
  if (!db) {
    throw new Error('MongoDB connection is required to run migrations');
  }

  const changelogName = migrateConfig.changelogCollectionName || 'changelog';
  const changelog = db.collection(changelogName);
  const files = await loadMigrationFiles(migrationsDir);
  const appliedDocs = await changelog.find({}).sort({ appliedAt: 1 }).toArray();
  const appliedSet = new Set(appliedDocs.map(doc => doc.fileName));

  if (command === 'status') {
    return files.map(fileName => ({
      fileName,
      appliedAt: appliedDocs.find(d => d.fileName === fileName)?.appliedAt || 'PENDING',
    }));
  }

  if (command === 'up') {
    const applied = [];
    for (const fileName of files) {
      if (appliedSet.has(fileName)) continue;
      const mod = await import(pathToFileURL(path.join(migrationsDir, fileName)).href);
      if (typeof mod.up === 'function') {
        await mod.up(db, mongoose.connection.getClient?.());
      }
      await changelog.insertOne({ fileName, appliedAt: new Date() });
      applied.push(fileName);
    }
    return { applied };
  }

  if (command === 'down') {
    const last = [...appliedDocs].reverse().find(doc => files.includes(doc.fileName));
    if (!last) {
      return { reverted: null };
    }
    const mod = await import(pathToFileURL(path.join(migrationsDir, last.fileName)).href);
    if (typeof mod.down === 'function') {
      await mod.down(db, mongoose.connection.getClient?.());
    }
    await changelog.deleteOne({ _id: last._id });
    return { reverted: last.fileName };
  }

  throw new Error(`Unknown migration command: ${command}`);
}

async function runCli() {
  const command = process.argv[2] || 'status';
  const mongoUri = process.env.MONGO_URI || migrateConfig.mongodb.url;
  await mongoose.connect(mongoUri);
  try {
    const result = await runMigrations(command);
    logger.info(`Migration ${command} complete`, { result });
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(err => {
    logger.error('Migration command failed', { error: err.message });
    process.exit(1);
  });
}
