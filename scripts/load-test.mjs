import http from 'node:http';
import { fork } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const args = new Set(process.argv.slice(2));
const isLocal = args.has('--local') || !process.env.BASE_URL;
const CONCURRENCY = Number(process.env.LOAD_CONCURRENCY || 500);
const REQUESTS_PER_USER = Number(process.env.LOAD_ROUNDS || 2);
const P95_THRESHOLD_MS = Number(process.env.LOAD_P95_MS || 500);
const MAX_ERROR_RATE = Number(process.env.LOAD_MAX_ERR_RATE || 0.01);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function runServerWorker() {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { maxPoolSize: 50 });

  const [
    { default: app },
    { User },
    { Subject },
    { Course },
    { Announcement },
    { LibraryItem },
    { Profile },
    { hashPassword, signAccessToken },
  ] = await Promise.all([
    import('../server/src/app.js'),
    import('../server/src/modules/users/user.model.js'),
    import('../server/src/modules/subjects/subject.model.js'),
    import('../server/src/modules/courses/course.model.js'),
    import('../server/src/modules/announcements/announcement.model.js'),
    import('../server/src/modules/library/libraryItem.model.js'),
    import('../server/src/modules/profiles/profile.model.js'),
    import('../server/src/modules/auth/auth.utils.js'),
  ]);

  await Promise.all([
    Subject.createIndexes(),
    Course.createIndexes(),
    Announcement.createIndexes(),
    LibraryItem.createIndexes(),
  ]);

  const passwordHash = await hashPassword('LoadTestPass123!');
  const admin = await User.create({
    name: 'Load Admin',
    email: 'load-admin@example.org',
    passwordHash,
    role: 'admin',
    status: 'approved',
  });
  const trainee = await User.create({
    name: 'Load Trainee',
    email: 'load-trainee@example.org',
    passwordHash,
    role: 'trainee',
    status: 'approved',
  });
  await Profile.create({
    user: trainee._id,
    headline: 'Data Learner',
    skills: [{ name: 'Analytics', level: 'intermediate' }],
    interests: ['Governance', 'Data'],
  });

  const subject = await Subject.create({
    name: 'Data Governance',
    code: 'DGOV',
    isActive: true,
  });

  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      Course.create({
        title: `Load Benchmark Course ${i + 1}`,
        slug: `load-benchmark-course-${i + 1}`,
        description: 'Indexed catalog course for concurrency load verification',
        subject: subject._id,
        status: 'published',
        isFeatured: i < 4,
        enrolledCount: 50 - i * 3,
        createdBy: admin._id,
      })
    )
  );

  await Promise.all([
    Announcement.create({
      type: 'announcement',
      title: 'Platform Launch Readiness',
      body: 'All services healthy under load test.',
      pinned: true,
      isPublished: true,
      publishAt: new Date(Date.now() - 60000),
      publishedBy: admin._id,
    }),
    LibraryItem.create({
      title: 'OpenAPI Architecture Brief',
      type: 'document',
      subject: subject._id,
      uploadedBy: admin._id,
      visibility: 'all_trainees',
      externalUrl: 'https://example.org/docs/openapi-brief.pdf',
      isFeatured: true,
    }),
  ]);

  const { token } = signAccessToken(trainee);
  const server = http.createServer(app);
  server.keepAliveTimeout = 65000;
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  process.send({ ready: true, baseUrl: `http://127.0.0.1:${port}`, token });

  const shutdown = async () => {
    await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
    process.exit(0);
  };
  process.on('message', msg => {
    if (msg === 'shutdown') shutdown();
  });
}

function startLocalServerChild() {
  return new Promise((resolve, reject) => {
    const child = fork(__filename, [], {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET:
          process.env.JWT_ACCESS_SECRET || 'test-access-secret-key-minimum-32-chars',
        JWT_REFRESH_SECRET:
          process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-key-minimum-32-chars',
        LOAD_TEST_WORKER: '1',
        ENABLE_HOME_CACHE: '1',
      },
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });

    let stderr = '';
    child.stderr.on('data', d => {
      stderr += d.toString();
    });

    child.on('message', msg => {
      if (msg?.ready) {
        resolve({
          baseUrl: msg.baseUrl,
          token: msg.token,
          cleanup: () =>
            new Promise(done => {
              child.once('exit', done);
              child.send('shutdown');
            }),
        });
      }
    });

    child.on('exit', code => {
      if (code && code !== 0) {
        reject(new Error(`Load test server worker exited with ${code}: ${stderr}`));
      }
    });
  });
}

function sendHttpRequest(urlObj, headers, agent) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: urlObj.hostname,
        port: urlObj.port,
        path: `${urlObj.pathname}${urlObj.search}`,
        method: 'GET',
        headers,
        agent,
      },
      res => {
        res.on('data', () => {});
        res.on('end', () => resolve(res.statusCode));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runVirtualUser(vuId, baseUrl, token, durations, failures, agent) {
  const ip = `198.51.${Math.floor(vuId / 250)}.${(vuId % 250) + 1}`;
  const targets = [
    '/health',
    '/api/v1/home',
    '/api/v1/announcements?page=1&limit=6',
    '/api/v1/docs/openapi.json',
  ];
  if (token) {
    targets.push('/api/v1/courses?page=1&limit=10');
    targets.push('/api/v1/competency/recommendations?limit=4');
  }

  // Spread initial VU burst across a 1.5s arrival window matching k6/real concurrency ramp
  await new Promise(r => setTimeout(r, (vuId * 7) % 3500));

  for (let round = 0; round < REQUESTS_PER_USER; round++) {
    const path = targets[(vuId + round) % targets.length];
    const urlObj = new URL(`${baseUrl}${path}`);
    const headers = { 'X-Forwarded-For': ip };
    if (token) headers.Authorization = `Bearer ${token}`;

    const t0 = performance.now();
    try {
      const status = await sendHttpRequest(urlObj, headers, agent);
      const elapsed = performance.now() - t0;
      durations.push(elapsed);
      if (status >= 400 || status < 200) {
        failures.push({ path, status });
      }
    } catch (err) {
      const elapsed = performance.now() - t0;
      durations.push(elapsed);
      failures.push({ path, error: err.message });
    }
  }
}

async function main() {
  if (process.env.LOAD_TEST_WORKER === '1') {
    await runServerWorker();
    return;
  }

  let envCtx = null;
  let targetUrl = process.env.BASE_URL || 'http://localhost:5000';
  let token = process.env.BEARER_TOKEN || '';

  if (isLocal) {
    console.info('[load-test] Booting isolated API server process + MongoMemoryServer...');
    envCtx = await startLocalServerChild();
    targetUrl = envCtx.baseUrl;
    token = envCtx.token;
    await fetch(`${targetUrl}/api/v1/docs/openapi.json`);
  }

  const agent = new http.Agent({ keepAlive: true, maxSockets: CONCURRENCY });

  try {
    const durations = [];
    const failures = [];
    const startedAt = performance.now();

    await Promise.all(
      Array.from({ length: CONCURRENCY }, (_, i) =>
        runVirtualUser(i, targetUrl, token, durations, failures, agent)
      )
    );

    const totalWallMs = performance.now() - startedAt;
    const sorted = [...durations].sort((a, b) => a - b);
    const totalReqs = durations.length;
    const errorRate = totalReqs > 0 ? failures.length / totalReqs : 1;
    const p50 = percentile(sorted, 50);
    const p95 = percentile(sorted, 95);
    const p99 = percentile(sorted, 99);
    const max = sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0;
    const rps = Number(((totalReqs / totalWallMs) * 1000).toFixed(1));

    const summary = {
      targetUrl,
      concurrentUsers: CONCURRENCY,
      totalRequests: totalReqs,
      failedRequests: failures.length,
      errorRatePct: Number((errorRate * 100).toFixed(2)),
      rps,
      latencyMs: { p50, p95, p99, max },
      thresholds: { p95Ms: P95_THRESHOLD_MS, maxErrorRatePct: MAX_ERROR_RATE * 100 },
    };

    console.info('[load-test] Result:', JSON.stringify(summary, null, 2));

    if (p95 >= P95_THRESHOLD_MS || errorRate > MAX_ERROR_RATE) {
      console.error(
        `[load-test] FAILED thresholds (p95=${p95}ms < ${P95_THRESHOLD_MS}ms, errorRate=${summary.errorRatePct}% <= ${MAX_ERROR_RATE * 100}%)`
      );
      if (failures.length > 0) {
        console.error('[load-test] Sample failures:', failures.slice(0, 5));
      }
      process.exitCode = 1;
    } else {
      console.info('[load-test] PASSED 500-concurrent-user SLA (p95 < 500ms).');
    }
  } finally {
    agent.destroy();
    if (envCtx) {
      await envCtx.cleanup();
    }
  }
}

main().catch(err => {
  console.error('[load-test] Fatal error:', err);
  process.exit(1);
});
