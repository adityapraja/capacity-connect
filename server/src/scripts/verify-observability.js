import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import request from 'supertest';
import app from '../app.js';
import {
  SENTRY_ALERT_RULES,
  captureMessage,
  evaluateAlertThresholds,
  getLatencyMetrics,
} from '../config/sentry.js';
import { env } from '../config/env.js';
import logger from '../utils/logger.js';

/**
 * Verifies API health/readiness endpoints, latency tracking, and Sentry alert rules.
 */
export async function verifyObservability({ expressApp = app } = {}) {
  const healthRes = await request(expressApp).get('/health');
  const readyRes = await request(expressApp).get('/ready');
  const latencyMetrics = getLatencyMetrics();
  const sampleAlerts = evaluateAlertThresholds({
    errorRate5xx: latencyMetrics.window5m.errorRate5xx,
    dbPoolUtilization: 10,
    queueBacklog: 0,
  });

  if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
    captureMessage('Capacity Connect observability verification ping', 'info');
  }

  const ok =
    healthRes.status === 200 &&
    healthRes.body?.data?.status === 'ok' &&
    readyRes.status === 200 &&
    readyRes.body?.data?.mongo === 'connected' &&
    Boolean(latencyMetrics.endpoints['GET /health']);

  return {
    ok,
    healthStatus: healthRes.status,
    readyStatus: readyRes.status,
    readyData: readyRes.body?.data,
    trackedEndpoints: Object.keys(latencyMetrics.endpoints),
    alertRulesConfigured: Object.keys(SENTRY_ALERT_RULES),
    activeAlerts: sampleAlerts,
    sentryDsnConfigured: Boolean(env.SENTRY_DSN),
  };
}

async function runCli() {
  await mongoose.connect(env.MONGO_URI);
  try {
    const report = await verifyObservability();
    logger.info('Observability verification report', report);
    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch(async err => {
    logger.error('Observability verification failed', { error: err.message });
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
