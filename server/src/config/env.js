import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters long'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  TRUST_PROXY: z.string().optional().default(''),
  TRANSLATION_PROVIDER: z.enum(['mock', 'google', 'libretranslate']).default('mock'),
  GOOGLE_TRANSLATE_API_KEY: z.string().optional().default(''),
  LIBRETRANSLATE_BASE_URL: z.string().url().default('http://localhost:5000'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;
const clientOrigins = raw.CLIENT_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const trustProxy =
  raw.TRUST_PROXY !== ''
    ? raw.TRUST_PROXY === 'true' || raw.TRUST_PROXY === '1'
    : raw.NODE_ENV === 'production';

export const env = {
  ...raw,
  CLIENT_ORIGINS: clientOrigins,
  TRUST_PROXY: trustProxy,
};
