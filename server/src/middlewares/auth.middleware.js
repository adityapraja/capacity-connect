import { verifyAccessToken } from '../modules/auth/auth.utils.js';
import { ApiError } from '../utils/ApiError.js';

const STATUS_ERROR_MAP = {
  pending: { code: 'ACCOUNT_PENDING', message: 'Your account is awaiting approval.' },
  rejected: { code: 'ACCOUNT_REJECTED', message: 'Your account registration was rejected.' },
  suspended: { code: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended.' },
};

// Phase 0 no-op blacklist hook; Phase 1/2 wires Redis jti + user revocation lookup here.
let tokenBlacklistChecker = async () => false;
let userRevocationChecker = async () => false;

export function setTokenBlacklistChecker(checker) {
  tokenBlacklistChecker = typeof checker === 'function' ? checker : async () => false;
}

export function setUserRevocationChecker(checker) {
  userRevocationChecker = typeof checker === 'function' ? checker : async () => false;
}

/**
 * Verifies Bearer JWT, rejects revoked/non-approved accounts, and attaches `req.user`.
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers?.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(ApiError.unauthorized('UNAUTHENTICATED', 'Authentication token is required'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(ApiError.unauthorized('UNAUTHENTICATED', 'Authentication token is required'));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err?.name === 'TokenExpiredError') {
        return next(ApiError.unauthorized('TOKEN_EXPIRED', 'Access token has expired'));
      }
      return next(ApiError.unauthorized('UNAUTHENTICATED', 'Invalid authentication token'));
    }

    if (payload.jti && (await tokenBlacklistChecker(payload.jti))) {
      return next(
        ApiError.unauthorized('UNAUTHENTICATED', 'Authentication token has been revoked')
      );
    }

    if (payload.sub && (await userRevocationChecker(payload.sub, payload))) {
      return next(
        ApiError.unauthorized('UNAUTHENTICATED', 'Session invalidated; please sign in again')
      );
    }

    if (payload.status !== 'approved') {
      const mapped = STATUS_ERROR_MAP[payload.status] || {
        code: 'FORBIDDEN',
        message: 'Account is not active',
      };
      return next(ApiError.forbidden(mapped.code, mapped.message));
    }

    req.user = {
      id: payload.sub,
      role: payload.role,
      status: payload.status,
      jti: payload.jti,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Restricts route access to users holding one of `allowedRoles`.
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('UNAUTHENTICATED', 'Authentication is required'));
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden('FORBIDDEN', 'You do not have permission to perform this action')
      );
    }
    return next();
  };
}

export default { authenticate, authorize, setTokenBlacklistChecker, setUserRevocationChecker };
