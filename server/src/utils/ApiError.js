export class ApiError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message = 'Bad request', details = null) {
    return new ApiError(400, 'BAD_REQUEST', message, details);
  }

  static badRequestWithCode(code, message = 'Bad request', details = null) {
    return new ApiError(400, code, message, details);
  }

  static validationError(message = 'Request validation failed', details = null) {
    return new ApiError(422, 'VALIDATION_ERROR', message, details);
  }

  static unauthorized(code = 'UNAUTHENTICATED', message = 'Authentication required') {
    return new ApiError(401, code, message);
  }

  static forbidden(code = 'FORBIDDEN', message = 'Access denied') {
    return new ApiError(403, code, message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  static conflict(code = 'CONFLICT', message = 'Resource conflict') {
    return new ApiError(409, code, message);
  }

  static tooLarge(message = 'Payload too large') {
    return new ApiError(413, 'FILE_TOO_LARGE', message);
  }

  static unsupportedMediaType(message = 'Unsupported file type') {
    return new ApiError(415, 'UNSUPPORTED_FILE_TYPE', message);
  }

  static rateLimited(message = 'Too many requests') {
    return new ApiError(429, 'RATE_LIMITED', message);
  }

  static internal(message = 'Internal server error') {
    return new ApiError(500, 'INTERNAL_ERROR', message);
  }
}

export default ApiError;
