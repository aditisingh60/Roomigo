import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const profileRouter = Router();
const profileSchema = z.object({
  profilePic: z.string().max(2_000_000).optional(), name: z.string().trim().min(2).max(100).optional(),
  age: z.coerce.number().int().min(18).max(120).optional(), gender: z.string().max(80).optional(),
  occupationType: z.string().max(100).optional(), institution: z.string().max(200).optional(), occupation: z.string().max(200).optional(), bio: z.string().max(2000).optional(),
  smoking: z.string().max(80).optional(), drinking: z.string().max(80).optional(), sleepSchedule: z.string().max(80).optional(), cleanliness: z.string().max(80).optional(), pets: z.string().max(100).optional(),
  bhk: z.string().max(40).optional(), bedroomType: z.string().max(80).optional(), bathroomType: z.string().max(80).optional(), furnishing: z.string().max(80).optional(),
  preferredCity: z.string().max(120).optional(), preferredLocality: z.string().max(200).optional(), minBudget: z.coerce.number().nonnegative().optional(), maxBudget: z.coerce.number().nonnegative().optional(), currency: z.string().length(3).optional(), moveInDate: z.string().max(20).optional(),
  preferredLocations: z.array(z.object({ placeId: z.string().max(200), label: z.string().min(1).max(200), city: z.string().max(120).optional(), region: z.string().max(120).optional(), country: z.string().max(120).optional(), currency: z.string().length(3), coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]) }).strict()).max(10).optional(),
}).strict();

profileRouter.patch('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const updates = profileSchema.parse(req.body);
    if (updates.minBudget !== undefined && updates.maxBudget !== undefined && updates.minBudget > updates.maxBudget) return res.status(400).json({ message: 'Minimum budget cannot exceed maximum budget.' });
    const user = await User.findById(req.authUserId);
    if (!user) return res.status(404).json({ message: 'Account not found.' });
    if (updates.name) user.name = updates.name;
    user.profile = { ...(user.profile ?? {}), ...updates } as any;
    if (updates.preferredLocations?.length) {
      const primary = updates.preferredLocations[0]!;
      user.profile.location = { type: 'Point', coordinates: primary.coordinates } as any;
      user.profile.preferredCity = primary.city || primary.label;
      user.profile.preferredLocality = primary.label;
      user.profile.currency = primary.currency;
    }
    if (updates.name || updates.bio || updates.preferredCity || updates.minBudget !== undefined || updates.maxBudget !== undefined) user.onboardingCompleted = true;
    await user.save();
    return res.json({ user: { id: user.id, name: user.name, email: user.email, onboardingCompleted: user.onboardingCompleted, profile: user.profile } });
  } catch (error) { next(error); }
});
