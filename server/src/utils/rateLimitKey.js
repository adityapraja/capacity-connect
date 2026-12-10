import * as rateLimitPkg from 'express-rate-limit';

export const ipKeyGenerator = ip =>
  typeof rateLimitPkg.ipKeyGenerator === 'function' ? rateLimitPkg.ipKeyGenerator(ip || '') : ip;
