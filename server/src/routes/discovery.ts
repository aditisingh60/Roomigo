import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const discoveryRouter = Router();
const querySchema = z.object({ longitude: z.coerce.number().min(-180).max(180), latitude: z.coerce.number().min(-90).max(90), radiusKm: z.coerce.number().min(1).max(100).default(25), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) });

discoveryRouter.get('/roommates', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { longitude, latitude, radiusKm, page, limit } = querySchema.parse(req.query);
    const filter = { _id: { $ne: req.authUserId }, onboardingCompleted: true, 'profile.location': { $near: { $geometry: { type: 'Point', coordinates: [longitude, latitude] }, $maxDistance: radiusKm * 1000 } } };
    const [users, total] = await Promise.all([
      User.find(filter).select('name profile onboardingCompleted').skip((page - 1) * limit).limit(limit),
      User.countDocuments({ _id: { $ne: req.authUserId }, onboardingCompleted: true, 'profile.location': { $geoWithin: { $centerSphere: [[longitude, latitude], radiusKm / 6378.1] } } }),
    ]);
    return res.json({ items: users.map((user: any) => ({ id: user.id, name: user.name, onboardingCompleted: user.onboardingCompleted, profile: user.profile })), page, limit, total, pages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
});
