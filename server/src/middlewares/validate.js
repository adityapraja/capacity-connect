import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

export const validate = schema => {
  const middleware = async (req, res, next) => {
    try {
      if (schema.params) {
        req.params = await schema.params.parseAsync(req.params);
      }
      if (schema.query) {
        const parsedQuery = await schema.query.parseAsync(req.query);
        Object.defineProperty(req, 'query', {
          configurable: true,
          enumerable: true,
          writable: true,
          value: parsedQuery,
        });
      }
      if (schema.body) {
        req.body = await schema.body.parseAsync(req.body ?? {});
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.issues.map(issue => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        return next(ApiError.validationError('Request validation failed', details));
      }
      next(err);
    }
  };

  middleware.validationSchema = schema;
  return middleware;
};

export default validate;
