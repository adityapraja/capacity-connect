import * as Sentry from '@sentry/node';
import { env } from './env.js';
import logger from '../utils/logger.js';

export const EXPECTED_OPERATIONAL_CODES = new Set([
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'FORBIDDEN',
  'UNAUTHENTICATED',
  'ACCOUNT_PENDING',
  'ACCOUNT_REJECTED',
  'ACCOUNT_SUSPENDED',
  'BAD_REQUEST',
  'COURSE_FULL',
  'ALREADY_ENROLLED',
  'DEADLINE_PASSED',
  'ASSESSMENT_NOT_OPEN',
  'TIME_LIMIT_EXCEEDED',
  'ATTEMPT_LIMIT_REACHED',
  'NOT_ENROLLED',
  'INVALID_TOKEN',
  'TOKEN_EXPIRED',
  'EMAIL_EXISTS',
  'CONFLICT',
  'RATE_LIMITED',
  'DUPLICATE_FEEDBACK',
  'EDIT_WINDOW_EXPIRED',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FILE_TYPE',
]);

const EXPECTED_ERROR_NAMES = new Set([
  'ValidationError',
  'JsonWebTokenError',
  'TokenExpiredError',
  'CastError',
]);

export const SENTRY_ALERT_RULES = {
  high5xxErrorRate: {
    metric: 'http.5xx_rate',
    thresholdPercent: 1,
    windowMinutes: 5,
    severity: 'critical',
  },
  jobFailure: {
    metric: 'job.failure',
    jobs: ['autoSubmitExpired', 'autoCloseQuestionnaires', 'issueCertificate', 'reconcileCounters'],
    thresholdCount: 1,
    severity: 'error',
  },
  dbPoolExhaustion: {
    metric: 'db.pool_utilization',
    thresholdPercent: 90,
    severity: 'critical',
  },
  redisQueueBacklog: {
    metric: 'redis.queue_backlog',
    thresholdCount: 1000,
    severity: 'warning',
  },
};

const MAX_SAMPLES_PER_ENDPOINT = 200;
const WINDOW_5M_MS = 5 * 60 * 1000;
const endpointLatencies = new Map();
const recentHttpStatuses = [];

/**
 * Determine if an error is an expected 4xx / client error that should not pollute Sentry.
 */
export function shouldIgnoreSentryError(error) {
  if (!error) return false;
  const statusCode = error.statusCode ?? error.status;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return true;
  }
  if (error.code && EXPECTED_OPERATIONAL_CODES.has(error.code)) {
    return true;
  }
  if (error.name && EXPECTED_ERROR_NAMES.has(error.name)) {
    return true;
  }
  return false;
}

/**
 * beforeSend filter: drops expected 4xx noise and normalizes error fingerprinting.
 */
export function filterSentryEvent(event, hint = {}) {
  const original = hint?.originalException;
  if (shouldIgnoreSentryError(original)) {
    return null;
  }

  const firstException = event?.exception?.values?.[0];
  if (firstException) {
    if (EXPECTED_ERROR_NAMES.has(firstException.type)) {
      return null;
    }

    if (firstException.type === 'ApiError') {
      const code = firstException.value?.match(/code["\s:]+([A-Z_]+)/)?.[1];
      if (code && EXPECTED_OPERATIONAL_CODES.has(code)) {
        return null;
      }
    }
  }

  const statusTag = Number(event?.tags?.statusCode ?? event?.contexts?.response?.status_code);
  if (Number.isFinite(statusTag) && statusTag >= 400 && statusTag < 500) {
    return null;
  }

  // Group similar errors by error type/code + route or job name
  const errorKey =
    original?.code || firstException?.type || event?.tags?.jobName || 'UnhandledError';
  const scopeKey = event?.tags?.route || event?.transaction || event?.tags?.jobName || 'global';
  return {
    ...event,
    fingerprint: [String(errorKey), String(scopeKey)],
  };
}

/**
 * Evaluate runtime metrics against configured alert thresholds.
 */
export function evaluateAlertThresholds({
  errorRate5xx = 0,
  dbPoolUtilization = 0,
  queueBacklog = 0,
} = {}) {
  const alerts = [];

  if (errorRate5xx > SENTRY_ALERT_RULES.high5xxErrorRate.thresholdPercent) {
    alerts.push({
      rule: 'high5xxErrorRate',
      severity: SENTRY_ALERT_RULES.high5xxErrorRate.severity,
      value: errorRate5xx,
      threshold: SENTRY_ALERT_RULES.high5xxErrorRate.thresholdPercent,
      message: `5xx error rate ${errorRate5xx.toFixed(2)}% exceeds ${SENTRY_ALERT_RULES.high5xxErrorRate.thresholdPercent}% in 5m window`,
    });
  }

  if (dbPoolUtilization >= SENTRY_ALERT_RULES.dbPoolExhaustion.thresholdPercent) {
    alerts.push({
      rule: 'dbPoolExhaustion',
      severity: SENTRY_ALERT_RULES.dbPoolExhaustion.severity,
      value: dbPoolUtilization,
      threshold: SENTRY_ALERT_RULES.dbPoolExhaustion.thresholdPercent,
      message: `DB connection pool utilization ${dbPoolUtilization.toFixed(1)}% exceeds threshold`,
    });
  }

  if (queueBacklog > SENTRY_ALERT_RULES.redisQueueBacklog.thresholdCount) {
    alerts.push({
      rule: 'redisQueueBacklog',
      severity: SENTRY_ALERT_RULES.redisQueueBacklog.severity,
      value: queueBacklog,
      threshold: SENTRY_ALERT_RULES.redisQueueBacklog.thresholdCount,
      message: `Redis queue backlog ${queueBacklog} exceeds ${SENTRY_ALERT_RULES.redisQueueBacklog.thresholdCount}`,
    });
  }

  return alerts;
}

function recordEndpointSample(routeKey, durationMs, statusCode) {
  const now = Date.now();
  recentHttpStatuses.push({ ts: now, is5xx: statusCode >= 500 });
  while (recentHttpStatuses.length > 0 && now - recentHttpStatuses[0].ts > WINDOW_5M_MS) {
    recentHttpStatuses.shift();
  }

  let samples = endpointLatencies.get(routeKey);
  if (!samples) {
    samples = [];
    endpointLatencies.set(routeKey, samples);
  }
  samples.push(durationMs);
  if (samples.length > MAX_SAMPLES_PER_ENDPOINT) {
    samples.shift();
  }
}

export function getLatencyMetrics() {
  const endpoints = {};
  for (const [routeKey, samples] of endpointLatencies.entries()) {
    if (samples.length === 0) continue;
    const sorted = [...samples].sort((a, b) => a - b);
    const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    endpoints[routeKey] = {
      count: sorted.length,
      p95Ms: Number(sorted[p95Index].toFixed(2)),
      maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
    };
  }

  const totalRequests = recentHttpStatuses.length;
  const count5xx = recentHttpStatuses.filter(s => s.is5xx).length;
  const errorRate5xx = totalRequests > 0 ? (count5xx / totalRequests) * 100 : 0;

  return {
    endpoints,
    window5m: {
      totalRequests,
      count5xx,
      errorRate5xx: Number(errorRate5xx.toFixed(2)),
    },
  };
}

export function resetLatencyMetrics() {
  endpointLatencies.clear();
  recentHttpStatuses.length = 0;
}

export function performanceMonitoringMiddleware(req, res, next) {
  const startNs = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const routePath = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : req.path;
    const routeKey = `${req.method} ${routePath}`;
    recordEndpointSample(routeKey, durationMs, res.statusCode);
  });
  next();
}

// Initialize Sentry handlers only when DSN is configured
let SentryRequestHandler = (req, res, next) => next();
let SentryErrorHandler = (err, req, res, next) => next(err);

if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate: 0.1,
    profilesSampleRate: 0.1,
    beforeSend: filterSentryEvent,
  });

  if (typeof Sentry.expressErrorHandler === 'function') {
    SentryErrorHandler = Sentry.expressErrorHandler({
      shouldHandleError(error) {
        return !shouldIgnoreSentryError(error);
      },
    });
  }
}

export const initSentry = () => {
  // Sentry is initialized at module load time when DSN is configured
};

export const captureException = (error, context = {}) => {
  if (shouldIgnoreSentryError(error)) return;
  if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
    Sentry.captureException(error, { extra: context });
  }
};

export const captureMessage = (message, level = 'info') => {
  if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
    Sentry.captureMessage(message, level);
  }
};

/**
 * Wrap background job execution with duration tracking and failure alerting.
 */
export async function trackJobExecution(jobName, fn) {
  const start = Date.now();
  try {
    const run = async () => fn();
    if (env.SENTRY_DSN && env.NODE_ENV !== 'test' && typeof Sentry.startSpan === 'function') {
      return await Sentry.startSpan({ name: `job.${jobName}`, op: 'queue.process' }, run);
    }
    return await run();
  } catch (err) {
    logger.error(`Background job failed: ${jobName}`, {
      jobName,
      durationMs: Date.now() - start,
      error: err.message,
    });
    captureException(err, { jobName, durationMs: Date.now() - start, alertRule: 'jobFailure' });
    throw err;
  }
}

/**
 * Wrap DB query execution with latency tracking.
 */
export async function trackDbQueryDuration(operation, fn) {
  const start = Date.now();
  try {
    if (env.SENTRY_DSN && env.NODE_ENV !== 'test' && typeof Sentry.startSpan === 'function') {
      return await Sentry.startSpan({ name: operation, op: 'db.query' }, fn);
    }
    return await fn();
  } finally {
    const durationMs = Date.now() - start;
    if (durationMs > 500) {
      logger.warn('Slow DB query detected', { operation, durationMs });
    }
  }
}

export { SentryRequestHandler, SentryErrorHandler };

export default {
  initSentry,
  captureException,
  captureMessage,
  shouldIgnoreSentryError,
  filterSentryEvent,
  evaluateAlertThresholds,
  getLatencyMetrics,
  resetLatencyMetrics,
  performanceMonitoringMiddleware,
  trackJobExecution,
  trackDbQueryDuration,
  SENTRY_ALERT_RULES,
  SentryRequestHandler,
  SentryErrorHandler,
};
