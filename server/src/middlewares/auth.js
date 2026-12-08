import { ApiError } from '../utils/ApiError.js';
import { authenticate as jwtAuthenticate, authorize as jwtAuthorize } from './auth.middleware.js';

const TEST_USER_HEADER = 'x-test-user';

export const authenticate = (req, res, next) => {
  const testUser = process.env.NODE_ENV === 'test' && req.headers[TEST_USER_HEADER];
  if (testUser) {
    try {
      const user = JSON.parse(testUser);
      req.user = {
        id: user.id,
        role: user.role || 'trainee',
        status: user.status || 'approved',
        ...user,
      };
      return next();
    } catch {
      return next(ApiError.unauthorized('INVALID_TEST_USER', 'Invalid x-test-user header'));
    }
  }

  return jwtAuthenticate(req, res, next);
};
authenticate.isAuthMiddleware = true;

export const optionalAuthenticate = (req, res, next) => {
  const hasTestUser = process.env.NODE_ENV === 'test' && req.headers[TEST_USER_HEADER];
  const hasBearer = Boolean(req.headers?.authorization?.startsWith('Bearer '));
  if (!hasTestUser && !hasBearer) {
    return next();
  }
  return authenticate(req, res, err => {
    if (err) {
      req.user = undefined;
    }
    return next();
  });
};
optionalAuthenticate.isOptionalAuth = true;

export const authorize = (...allowedRoles) => {
  const middleware = (req, res, next) => {
    if (req.user && req.user.status && req.user.status !== 'approved') {
      const code =
        req.user.status === 'pending'
          ? 'ACCOUNT_PENDING'
          : req.user.status === 'rejected'
            ? 'ACCOUNT_REJECTED'
            : 'ACCOUNT_SUSPENDED';
      return next(ApiError.forbidden(code, `Account is ${req.user.status}`));
    }
    return jwtAuthorize(...allowedRoles)(req, res, next);
  };
  middleware.allowedRoles = allowedRoles;
  return middleware;
};

export default { authenticate, optionalAuthenticate, authorize };
