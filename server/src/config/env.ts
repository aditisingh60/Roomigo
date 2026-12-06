import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const envPath = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../.env'),
  resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env'),
].find(existsSync);
if (envPath) dotenv.config({ path: envPath });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  MAPBOX_ACCESS_TOKEN: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
});

export const env = envSchema.parse(process.env);
export const clientOrigins = env.NODE_ENV === 'development'
  ? [env.CLIENT_ORIGIN, env.CLIENT_ORIGIN.replace('localhost', '127.0.0.1'), env.CLIENT_ORIGIN.replace('127.0.0.1', 'localhost')]
  : [env.CLIENT_ORIGIN];
