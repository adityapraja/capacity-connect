import * as Sentry from '@sentry/node';
import { env } from './env.js';

// Initialize Sentry handlers only when DSN is configured
let SentryRequestHandler = (req, res, next) => next();
let SentryErrorHandler = (err, req, res, next) => next(err);

if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate: 0.1,
    profilesSampleRate: 0.1,
    beforeSend(event) {
      // Filter out expected operational errors
      if (event.exception) {
        const error = event.exception.values?.[0];
        if (error?.type === 'ApiError') {
          const code = error.value?.match(/code["\s:]+([A-Z_]+)/)?.[1];
          // Don't send expected operational errors to Sentry
          const expectedCodes = [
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
          ];
          if (expectedCodes.includes(code)) {
            return null;
          }
        }
      }
      return event;
    },
  });
  SentryRequestHandler = Sentry.Handlers.requestHandler();
  SentryErrorHandler = Sentry.Handlers.errorHandler({
    shouldHandleError(error) {
      if (error.name === 'ApiError') return false;
      return true;
    },
  });
}

export const initSentry = () => {
  // Sentry is initialized at module load time when DSN is configured
};

export const captureException = (error, context = {}) => {
  if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
    Sentry.captureException(error, { extra: context });
  }
};

export const captureMessage = (message, level = 'info') => {
  if (env.SENTRY_DSN && env.NODE_ENV !== 'test') {
    Sentry.captureMessage(message, level);
  }
};

export { SentryRequestHandler, SentryErrorHandler };

export default {
  initSentry,
  captureException,
  captureMessage,
  SentryRequestHandler,
  SentryErrorHandler,
};
