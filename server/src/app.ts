import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { profileRouter } from './routes/profile.js';

export const app = express();
app.disable('x-powered-by');
app.use(pinoHttp());
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.get('/health/live', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/v1/auth', rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }), authRouter);
app.use('/api/v1/me/profile', profileRouter);
app.use((_req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) return res.status(400).json({ message: error.issues[0]?.message ?? 'Invalid request.' });
  if (process.env.NODE_ENV !== 'production') console.error(error);
  return res.status(500).json({ message: 'An unexpected server error occurred.' });
});
