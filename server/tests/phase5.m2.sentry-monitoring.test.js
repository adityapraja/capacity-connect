import request from 'supertest';
import app from '../src/app.js';
import { ApiError } from '../src/utils/ApiError.js';
import {
  SENTRY_ALERT_RULES,
  evaluateAlertThresholds,
  filterSentryEvent,
  getLatencyMetrics,
  resetLatencyMetrics,
  shouldIgnoreSentryError,
} from '../src/config/sentry.js';

describe('Phase 5 M2 - Sentry Noise Filtering & Performance Monitoring', () => {
  beforeEach(() => {
    resetLatencyMetrics();
  });

  test('filters out expected 4xx and operational errors', () => {
    expect(shouldIgnoreSentryError(ApiError.notFound('Missing'))).toBe(true);
    expect(shouldIgnoreSentryError(ApiError.badRequest('Invalid input'))).toBe(true);
    expect(shouldIgnoreSentryError(ApiError.forbidden('FORBIDDEN', 'Denied'))).toBe(true);
    expect(shouldIgnoreSentryError(ApiError.unauthorized())).toBe(true);
    expect(shouldIgnoreSentryError(ApiError.internal('Boom'))).toBe(false);

    expect(
      filterSentryEvent(
        { exception: { values: [{ type: 'ValidationError', value: 'bad' }] } },
        { originalException: { name: 'ValidationError' } }
      )
    ).toBeNull();
  });

  test('fingerprints 5xx errors by error type/code and route', () => {
    const err = ApiError.internal('Database timeout');
    const filtered = filterSentryEvent(
      {
        tags: { route: 'GET /api/v1/courses' },
        exception: { values: [{ type: 'Error', value: 'Database timeout' }] },
      },
      { originalException: err }
    );

    expect(filtered).not.toBeNull();
    expect(filtered.fingerprint).toEqual(['INTERNAL_ERROR', 'GET /api/v1/courses']);
  });

  test('evaluates alert rules for 5xx rate, DB pool exhaustion, and Redis backlog', () => {
    expect(SENTRY_ALERT_RULES.high5xxErrorRate.thresholdPercent).toBe(1);
    expect(SENTRY_ALERT_RULES.redisQueueBacklog.thresholdCount).toBe(1000);

    const triggered = evaluateAlertThresholds({
      errorRate5xx: 2.5,
      dbPoolUtilization: 95,
      queueBacklog: 1200,
    });
    expect(triggered.map(a => a.rule)).toEqual([
      'high5xxErrorRate',
      'dbPoolExhaustion',
      'redisQueueBacklog',
    ]);

    expect(
      evaluateAlertThresholds({ errorRate5xx: 0.2, dbPoolUtilization: 30, queueBacklog: 10 })
    ).toEqual([]);
  });

  test('tracks p95 API latency and 5xx rate window', async () => {
    await request(app).get('/health');
    await request(app).get('/health');

    const metrics = getLatencyMetrics();
    expect(metrics.endpoints['GET /health']).toBeDefined();
    expect(metrics.endpoints['GET /health'].count).toBe(2);
    expect(metrics.endpoints['GET /health'].p95Ms).toBeGreaterThanOrEqual(0);
    expect(metrics.window5m.totalRequests).toBe(2);
    expect(metrics.window5m.errorRate5xx).toBe(0);
  });
});
