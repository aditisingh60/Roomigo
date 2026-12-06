import { Router } from 'express';
import { createHash } from 'node:crypto';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { z } from 'zod';

export const uploadsRouter = Router();
uploadsRouter.post('/cloudinary/signature', requireAuth, (req, res) => {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = env;
  if (!cloudName || !apiKey || !secret) return res.status(503).json({ message: 'Image uploads are not configured.' });
  const timestamp = Math.floor(Date.now() / 1000);
  const { folder = 'roomigo/listings' } = z.object({ folder: z.enum(['roomigo/listings', 'roomigo/chat']).optional() }).strict().parse(req.body);
  const signature = createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${secret}`).digest('hex');
  return res.json({ cloudName, apiKey, timestamp, folder, signature });
});
