import mongoose from 'mongoose';
import { execFileSync } from 'node:child_process';
import request from 'supertest';
import app from '../src/app.js';
import { runMigrations } from '../src/scripts/migrate.js';
import { runSeeds } from '../src/seeds/index.js';
import { seedAdmin } from '../src/seeds/admin.seed.js';
import { verifyDataIntegrity } from '../src/scripts/verify-data-integrity.js';
import { verifyObservability } from '../src/scripts/verify-observability.js';
import { Course } from '../src/modules/courses/index.js';
import { Subject } from '../src/modules/subjects/index.js';
import { User } from '../src/modules/users/index.js';
import { Enrollment } from '../src/modules/enrollments/index.js';
import { Questionnaire } from '../src/modules/questionnaires/index.js';
import { Question } from '../src/modules/questions/index.js';
import { Attempt } from '../src/modules/attempts/index.js';
import { Certificate } from '../src/modules/certificates/index.js';

describe('Migrations, Seeds & Observability', () => {
  afterEach(async () => {
    await Certificate.deleteMany({});
    await Attempt.deleteMany({});
    await Question.deleteMany({});
    await Questionnaire.deleteMany({});
    await Enrollment.deleteMany({});
    await Course.deleteMany({});
    await Subject.deleteMany({});
    await User.deleteMany({});
    const changelog = mongoose.connection.db.collection('changelog');
    await changelog.deleteMany({});
  });

  test('migrations run up, report status, revert down, and re-apply idempotently', async () => {
    const pending = await runMigrations('status');
    expect(pending.length).toBeGreaterThanOrEqual(1);
    expect(pending[0].appliedAt).toBe('PENDING');

    const up1 = await runMigrations('up');
    expect(up1.applied).toContain('20261208000100-phase5-m2-indexes.js');

    const up2 = await runMigrations('up');
    expect(up2.applied).toEqual([]);

    const down = await runMigrations('down');
    expect(down.reverted).toBe('20261208000100-phase5-m2-indexes.js');

    const up3 = await runMigrations('up');
    expect(up3.applied).toContain('20261208000100-phase5-m2-indexes.js');
  });

  test('production and UAT seeds are idempotent and pass verifyDataIntegrity cleanly', async () => {
    const prod = await runSeeds({ mode: 'production' });
    expect(prod.adminSummary.created).toBe(true);
    expect(prod.subjectSummary.created).toBeGreaterThan(0);
    expect(prod.uatSummary).toBeNull();

    const uat1 = await runSeeds({ mode: 'uat' });
    expect(uat1.uatSummary.courseSlug).toBe('uat-data-analytics-foundations');
    expect(uat1.uatSummary.certificateNo).toMatch(/^CERT-\d{4}-\d{6}$/);

    // Re-running UAT seed does not duplicate records
    const uat2 = await runSeeds({ mode: 'uat' });
    expect(uat2.adminSummary.created).toBe(false);
    expect(uat2.subjectSummary.created).toBe(0);
    expect(uat2.uatSummary.certificateNo).toBe(uat1.uatSummary.certificateNo);

    const integrity = await verifyDataIntegrity();
    expect(integrity.ok).toBe(true);
    expect(integrity.issueCount).toBe(0);

    // Introduce counter drift and verify report-only mode does NOT mutate DB before fix
    await Course.updateOne({ slug: 'uat-data-analytics-foundations' }, { enrolledCount: 99 });
    const drifted = await verifyDataIntegrity();
    expect(drifted.ok).toBe(false);
    expect(drifted.issues.courseCounterDrift.length).toBe(1);

    const stillDrifted = await Course.findOne({ slug: 'uat-data-analytics-foundations' }).lean();
    expect(stillDrifted.enrolledCount).toBe(99);

    const fixed = await verifyDataIntegrity({ fix: true });
    expect(fixed.ok).toBe(true);
  });

  test('seeded admin from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD can log in', async () => {
    const prevEmail = process.env.SEED_ADMIN_EMAIL;
    const prevPassword = process.env.SEED_ADMIN_PASSWORD;
    process.env.SEED_ADMIN_EMAIL = 'admin@capacity-connect.local';
    process.env.SEED_ADMIN_PASSWORD = 'ChangeMe123!';
    try {
      const seeded = await seedAdmin();
      expect(seeded).toEqual({ email: 'admin@capacity-connect.local', created: true });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'admin@capacity-connect.local',
        password: 'ChangeMe123!',
      });
      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe('admin');
      expect(res.body.data.accessToken).toBeTruthy();
    } finally {
      if (prevEmail === undefined) delete process.env.SEED_ADMIN_EMAIL;
      else process.env.SEED_ADMIN_EMAIL = prevEmail;
      if (prevPassword === undefined) delete process.env.SEED_ADMIN_PASSWORD;
      else process.env.SEED_ADMIN_PASSWORD = prevPassword;
    }
  });

  test('blocks UAT seeds when NODE_ENV=production', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(runSeeds({ mode: 'uat' })).rejects.toThrow(/NODE_ENV=production/);
      const uatUser = await User.findOne({ email: 'trainer.uat@capacity-connect.local' }).lean();
      expect(uatUser).toBeNull();
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  test('readiness probe and verifyObservability confirm health, DB connection, 503 degraded state, and env validation', async () => {
    const readyRes = await request(app).get('/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.data.status).toBe('ready');
    expect(readyRes.body.data.mongo).toBe('connected');

    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      get: () => 0,
    });
    try {
      const degradedRes = await request(app).get('/ready');
      expect(degradedRes.status).toBe(503);
      expect(degradedRes.body.success).toBe(false);
      expect(degradedRes.body.data.status).toBe('not_ready');
      expect(degradedRes.body.data.mongo).toBe('disconnected');
    } finally {
      delete mongoose.connection.readyState;
    }

    expect(() =>
      execFileSync(
        process.execPath,
        ['-e', "import('./src/config/env.js').catch(() => process.exit(1))"],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            NODE_ENV: 'production',
            MONGO_URI: '',
            JWT_ACCESS_SECRET: 'short',
          },
          stdio: 'pipe',
        }
      )
    ).toThrow();

    const obs = await verifyObservability({ expressApp: app });
    expect(obs.ok).toBe(true);
    expect(obs.trackedEndpoints).toContain('GET /health');
    expect(obs.alertRulesConfigured).toContain('high5xxErrorRate');
  });
});
