import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import logger, { morganFormat } from './utils/logger.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { authenticate } from './middlewares/auth.js';
import { setTokenBlacklistChecker } from './middlewares/auth.middleware.js';
import { auditRoutes } from './modules/audit/index.js';
import { authRoutes, isAccessTokenBlacklisted } from './modules/auth/index.js';
import { courseRoutes } from './modules/courses/index.js';
import { subjectRoutes } from './modules/subjects/index.js';
import { adminUsersRoutes } from './modules/users/index.js';
import { ApiError } from './utils/ApiError.js';
import { enrollmentRoutes } from './modules/enrollments/index.js';
import { questionnaireRoutes, questionRoutes } from './modules/questionnaires/index.js';
import { attemptRoutes } from './modules/attempts/index.js';
import { initSentry, SentryRequestHandler, SentryErrorHandler } from './config/sentry.js';

setTokenBlacklistChecker(isAccessTokenBlacklisted);

initSentry();

const app = express();

app.use(SentryRequestHandler);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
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

app.get('/health', (req, res) => {
  res.json({
    success: true,
    data: { status: 'ok', service: 'capacity-connect-api', uptime: process.uptime() },
  });
});

app.get('/ready', (req, res) => {
  res.json({ success: true, data: { mongo: 'connected', redis: 'connected' } });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/admin/users', adminUsersRoutes);
app.use('/api/v1/admin/audit-logs', auditRoutes);
app.use('/api/v1/subjects', subjectRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1', enrollmentRoutes);
app.use('/api/v1/questionnaires', questionnaireRoutes);
app.use('/api/v1/questionnaires/:id/questions', questionRoutes);
app.use('/api/v1', attemptRoutes);
app.use('/api/v1', authenticate, (req, res, next) => {
  next(ApiError.notFound('Route not found'));
});

app.use(SentryErrorHandler);
app.use(errorHandler);

export default app;
