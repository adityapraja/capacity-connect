import { ApiError } from '../utils/ApiError.js';

const TEST_USER_HEADER = 'x-test-user';

export const authenticate = (req, res, next) => {
  const testUser = req.headers[TEST_USER_HEADER];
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

  // Phase 1+: real JWT validation will go here
  return next(ApiError.unauthorized('TOKEN_MISSING', 'Access token required'));
};

export const authorize =
  (...allowedRoles) =>
  (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('UNAUTHENTICATED', 'Authentication required'));
    }
    if (allowedRoles.length && !allowedRoles.includes(req.user.role)) {
      return next(ApiError.forbidden('FORBIDDEN', 'Insufficient role'));
    }
    if (req.user.status !== 'approved') {
      const code =
        req.user.status === 'pending'
          ? 'ACCOUNT_PENDING'
          : req.user.status === 'rejected'
            ? 'ACCOUNT_REJECTED'
            : 'ACCOUNT_SUSPENDED';
      return next(ApiError.forbidden(code, `Account is ${req.user.status}`));
    }
    next();
  };

export default { authenticate, authorize };
