import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const isTest = process.env.NODE_ENV === 'test';
if (!isTest) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  dotenv.config();
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGO_URI: isTest
    ? z.string().min(1).default('mongodb://127.0.0.1:27017/capacity_connect_test')
    : z.string().min(1),
  REDIS_URL: z.string().url().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: isTest
    ? z.string().min(32).default('test-access-secret-key-minimum-32-chars')
    : z.string().min(32),
  JWT_REFRESH_SECRET: isTest
    ? z.string().min(32).default('test-refresh-secret-key-minimum-32-chars')
    : z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL: z.string().default('7d'),
  CLIENT_URL: z.string().url().default('http://localhost:3000'),
  WEB_URL: z.string().url().default('http://localhost:3000'),
  API_PUBLIC_URL: z.string().url().optional(),
  COOKIE_DOMAIN: z.string().optional(),
  STORAGE_PROVIDER: z.string().default('cloudinary'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_URL: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('noreply@capacity-connect.local'),
  SENTRY_DSN: z.string().optional(),
  SEED_ADMIN_EMAIL: z.string().email().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  SEED_UAT_PASSWORD: z.string().optional(),
});

export const env = envSchema.parse(process.env);
export default env;
