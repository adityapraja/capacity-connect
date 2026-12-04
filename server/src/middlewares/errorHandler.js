import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import logger from '../utils/logger.js';

export const errorHandler = (err, req, res, next) => {
  const requestId = req.headers['x-request-id'] || 'unknown';

  if (err instanceof ApiError) {
    logger.warn(`${requestId} | ${err.code} | ${err.message}`, {
      requestId,
      code: err.code,
      statusCode: err.statusCode,
      details: err.details,
    });
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details,
        requestId,
      },
    });
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({
      success: false,
      error: {
        code: 'EMAIL_EXISTS',
        message: `${field} already exists`,
        details: [{ field, message: `${field} already exists` }],
        requestId,
      },
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      error: { code: 'INVALID_TOKEN', message: 'Invalid token', requestId },
    });
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: { code: 'TOKEN_EXPIRED', message: 'Token expired', requestId },
    });
  }

  logger.error(`${requestId} | INTERNAL_ERROR | ${err.message}`, {
    requestId,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  const message = env.NODE_ENV === 'production' ? 'Internal server error' : err.message;
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message, requestId },
  });
};

export default errorHandler;