import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('*'),
  MONGO_URI: z.string().default('mongodb://127.0.0.1:27017/aquaprice'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_change_in_production_32chars'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_change_in_production_32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  ADMIN_EMAIL: z.string().email().default('admin@aquaprice.local'),
  ADMIN_PASSWORD: z.string().min(8).default('ChangeMeStrongAdmin123!'),
  ADMIN_NAME: z.string().default('Aqua Admin'),
  RESEND_API_KEY: z.string().default(''),
  RESEND_FROM_EMAIL: z.string().default('AquaPrice <onboarding@resend.dev>'),
});

const cleanEnv: Record<string, string | undefined> = {};
for (const [key, value] of Object.entries(process.env)) {
  const trimmed = value?.trim();
  cleanEnv[key] = trimmed ? trimmed : undefined;
}

const parsed = envSchema.safeParse(cleanEnv);
if (!parsed.success) {
  const details = JSON.stringify(parsed.error.flatten().fieldErrors);
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = parsed.data;

/**
 * O(1) hash-set of configured admin emails for fast allowlist checks
 * without scanning arrays on each login or request.
 */
export const ADMIN_EMAIL_SET: ReadonlySet<string> = new Set(
  env.ADMIN_EMAIL.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);
