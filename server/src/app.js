import express from 'express';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import logger, { morganFormat } from './utils/logger.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { authenticate, authorize } from './middlewares/auth.js';
import { asyncHandler } from './utils/asyncHandler.js';
import {
  setTokenBlacklistChecker,
  setUserRevocationChecker,
} from './middlewares/auth.middleware.js';
import { announcementRoutes, homeRoutes } from './modules/announcements/index.js';
import { analyticsRoutes, analyticsController, reportsRoutes } from './modules/analytics/index.js';
import { auditRoutes } from './modules/audit/index.js';
import { authRoutes, isAccessTokenBlacklisted, isUserTokenRevoked } from './modules/auth/index.js';
import { competencyRoutes } from './modules/competency/index.js';
import { courseRoutes } from './modules/courses/index.js';
import { enrollmentRoutes } from './modules/enrollments/index.js';
import { feedbackRoutes } from './modules/feedback/index.js';
import { libraryRoutes } from './modules/library/index.js';
import { notificationRoutes } from './modules/notifications/index.js';
import { profileRoutes } from './modules/profiles/index.js';
import { questionnaireRoutes, questionRoutes } from './modules/questionnaires/index.js';
import { subjectRoutes } from './modules/subjects/index.js';
import { uploadRoutes } from './modules/uploads/index.js';
import { adminUsersRoutes } from './modules/users/index.js';
import { ApiError } from './utils/ApiError.js';
import { attemptRoutes } from './modules/attempts/index.js';
import { trainerMonitoringRoutes } from './modules/trainer-monitoring/index.js';
import { certificateRoutes } from './modules/certificates/index.js';
import { createDocsRouter } from './docs/openapi.js';
import {
  evaluateAlertThresholds,
  getLatencyMetrics,
  initSentry,
  performanceMonitoringMiddleware,
  SentryRequestHandler,
  SentryErrorHandler,
} from './config/sentry.js';

setTokenBlacklistChecker(isAccessTokenBlacklisted);
setUserRevocationChecker(isUserTokenRevoked);

initSentry();

const app = express();
app.set('trust proxy', 1);

app.use(SentryRequestHandler);
app.use(performanceMonitoringMiddleware);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);
const allowedOrigins = [...new Set([env.CLIENT_URL, env.WEB_URL].filter(Boolean))];
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(morgan(morganFormat, { stream: { write: msg => logger.info(msg.trim()) } }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.ip,
});
app.use('/api/', apiLimiter);

async function checkRedisReadiness() {
  if (env.NODE_ENV === 'test' || !env.REDIS_URL) {
    return 'skipped';
  }
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 1500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  try {
    await client.connect();
    const pong = await client.ping();
    return pong === 'PONG' ? 'connected' : 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    await client.quit().catch(() => {});
  }
}

app.get('/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'capacity-connect-api',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  });
});

app.get('/ready', async (req, res) => {
  const mongoConnected = mongoose.connection.readyState === 1;
  const redisStatus = await checkRedisReadiness();
  const metrics = getLatencyMetrics();
  const alerts = evaluateAlertThresholds({ errorRate5xx: metrics.window5m.errorRate5xx });
  const isReady = mongoConnected && (redisStatus === 'connected' || redisStatus === 'skipped');

  const payload = {
    status: isReady ? 'ready' : 'not_ready',
    mongo: mongoConnected ? 'connected' : 'disconnected',
    redis: redisStatus,
    metrics: {
      window5m: metrics.window5m,
      alerts,
    },
  };

  if (!isReady) {
    return res.status(503).json({ success: false, data: payload });
  }
  return res.json({ success: true, data: payload });
});

app.use(
  '/api/v1/docs',
  createDocsRouter(() => app)
);
app.use('/api/v1/home', homeRoutes);
app.use('/api/v1/announcements', announcementRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/admin/users', adminUsersRoutes);
app.use('/api/v1/profiles', profileRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/admin/analytics', analyticsRoutes);
app.post(
  '/api/v1/admin/counters/reconcile',
  authenticate,
  authorize('admin'),
  asyncHandler(analyticsController.reconcileCounters)
);
app.use('/api/v1/admin/reports', reportsRoutes);
app.use('/api/v1/admin/audit-logs', auditRoutes);
app.use('/api/v1/subjects', subjectRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/competency', competencyRoutes);
app.use('/api/v1/library-items', libraryRoutes);
app.use('/api/v1/feedback', feedbackRoutes);
app.use('/api/v1/uploads', uploadRoutes);
app.use('/api/v1', enrollmentRoutes);
app.use('/api/v1/questionnaires', questionnaireRoutes);
app.use('/api/v1/questionnaires/:id/questions', questionRoutes);
app.use('/api/v1', attemptRoutes);
app.use('/api/v1', trainerMonitoringRoutes);
app.use('/api/v1', certificateRoutes);
app.use('/api/v1', authenticate, (req, res, next) => {
  next(ApiError.notFound('Route not found'));
});

app.use(SentryErrorHandler);
app.use(errorHandler);

export default app;
