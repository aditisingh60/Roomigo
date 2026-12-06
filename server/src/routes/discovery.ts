import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { Like } from '../models/Like.js';
import { Match } from '../models/Match.js';
import { calculateCompatibility } from '../services/compatibility.js';
import { Types } from 'mongoose';

export const discoveryRouter = Router();
const querySchema = z.object({ longitude: z.coerce.number().min(-180).max(180), latitude: z.coerce.number().min(-90).max(90), radiusKm: z.coerce.number().min(1).max(100).default(25), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) });
const userIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid profile id.');

discoveryRouter.get('/roommates', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { longitude, latitude, radiusKm, page, limit } = querySchema.parse(req.query);
    const [ownUser, likes] = await Promise.all([User.findById(req.authUserId).select('profile'), Like.find({ from: req.authUserId }).select('to')]);
    const filter = { _id: { $ne: req.authUserId, $nin: likes.map((like) => like.to) }, onboardingCompleted: true, 'profile.location': { $near: { $geometry: { type: 'Point', coordinates: [longitude, latitude] }, $maxDistance: radiusKm * 1000 } } };
    const [users, total] = await Promise.all([
      User.find(filter).select('name profile onboardingCompleted').skip((page - 1) * limit).limit(limit),
      User.countDocuments({ _id: { $ne: req.authUserId, $nin: likes.map((like) => like.to) }, onboardingCompleted: true, 'profile.location': { $geoWithin: { $centerSphere: [[longitude, latitude], radiusKm / 6378.1] } } }),
    ]);
    const items = users.map((user: any) => ({ id: user.id, name: user.name, onboardingCompleted: user.onboardingCompleted, profile: user.profile, compatibilityScore: calculateCompatibility(ownUser?.profile ?? {}, user.profile ?? {}) })).sort((a, b) => b.compatibilityScore - a.compatibilityScore);
    return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
});

discoveryRouter.post('/likes/:userId', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const candidateId = userIdSchema.parse(req.params.userId);
    if (candidateId === req.authUserId) return res.status(400).json({ message: 'You cannot like your own profile.' });
    const candidate = await User.findOne({ _id: candidateId, onboardingCompleted: true });
    if (!candidate) return res.status(404).json({ message: 'Profile not found.' });
    await Like.updateOne({ from: req.authUserId, to: candidate._id }, { $setOnInsert: { from: req.authUserId, to: candidate._id } }, { upsert: true });
    const reciprocal = await Like.exists({ from: candidate._id, to: req.authUserId });
    if (!reciprocal) return res.status(201).json({ matched: false });
    const ids = [new Types.ObjectId(req.authUserId!), candidate._id].sort((a, b) => a.toHexString().localeCompare(b.toHexString()));
    try { await Match.updateOne({ users: ids }, { $set: { status: 'active', updatedAt: new Date() }, $setOnInsert: { users: ids } }, { upsert: true }); }
    catch (error) { if ((error as any).code !== 11000) throw error; }
    const own = await User.findById(req.authUserId).select('name profile');
    return res.status(201).json({ matched: true, match: { id: ids.join(':'), users: [own, candidate].map((user: any) => ({ id: user.id, name: user.name, profile: user.profile })) } });
  } catch (error) { return next(error); }
});

discoveryRouter.get('/likes', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const likes = await Like.find({ from: req.authUserId }).sort({ createdAt: -1 }).populate('to', 'name profile');
    return res.json({ items: likes.map((like: any) => ({ id: like.to.id, name: like.to.name, profile: like.to.profile })) });
  } catch (error) { return next(error); }
});

discoveryRouter.get('/matches', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const matches = await Match.find({ users: req.authUserId, status: 'active' }).sort({ createdAt: -1 }).populate('users', 'name profile');
    return res.json({ items: matches.map((match: any) => ({ id: match.id, users: match.users.map((user: any) => ({ id: user.id, name: user.name, profile: user.profile })) })) });
  } catch (error) { return next(error); }
});

discoveryRouter.delete('/matches/:matchId', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const matchId = userIdSchema.parse(req.params.matchId);
    const match = await Match.findOneAndUpdate({ _id: matchId, users: req.authUserId, status: 'active' }, { $set: { status: 'unmatched', updatedAt: new Date() } });
    if (!match) return res.status(404).json({ message: 'Match not found.' });
    return res.status(204).end();
  } catch (error) { return next(error); }
});

discoveryRouter.delete('/likes/:userId', requireAuth, async (req: AuthRequest, res, next) => {
  try { const userId = userIdSchema.parse(req.params.userId); await Like.deleteOne({ from: req.authUserId, to: userId }); return res.status(204).end(); }
  catch (error) { return next(error); }
});
