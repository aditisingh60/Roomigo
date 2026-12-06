import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const authRouter = Router();
const signupSchema = z.object({ name: z.string().trim().min(2).max(100), email: z.email().max(254), password: z.string().min(10).max(128) });
const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/api/v1/auth', maxAge: 30 * 24 * 60 * 60 * 1000 };
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function issueAccessToken(userId: string) {
  return jwt.sign({}, env.ACCESS_TOKEN_SECRET, { subject: userId, expiresIn: '15m' });
}
function issueRefreshToken(userId: string) {
  return jwt.sign({ nonce: crypto.randomUUID() }, env.REFRESH_TOKEN_SECRET, { subject: userId, expiresIn: '30d' });
}
function publicUser(user: any) {
  return { id: user.id, name: user.name, email: user.email, onboardingCompleted: user.onboardingCompleted, profile: user.profile ?? {} };
}
async function createSession(user: any, res: any) {
  const refreshToken = issueRefreshToken(user.id);
  user.refreshSessions.push({ tokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + 30 * 86400000) });
  await user.save();
  res.cookie('roomigo_refresh', refreshToken, cookieOptions);
  return { accessToken: issueAccessToken(user.id), user: publicUser(user) };
}

authRouter.post('/signup', async (req, res, next) => {
  try {
    const data = signupSchema.parse(req.body);
    const email = data.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists.' });
    const user = await User.create({ name: data.name, email, passwordHash: await bcrypt.hash(data.password, 12) });
    return res.status(201).json(await createSession(user, res));
  } catch (error) { next(error); }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) return res.status(401).json({ message: 'Invalid email or password.' });
    return res.json(await createSession(user, res));
  } catch (error) { next(error); }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const token = req.cookies?.roomigo_refresh;
    if (!token) return res.status(401).json({ message: 'Session expired. Please sign in again.' });
    let payload: jwt.JwtPayload;
    try { payload = jwt.verify(token, env.REFRESH_TOKEN_SECRET) as jwt.JwtPayload; }
    catch {
      res.clearCookie('roomigo_refresh', { ...cookieOptions, maxAge: undefined });
      return res.status(401).json({ message: 'Session expired. Please sign in again.' });
    }
    if (typeof payload.sub !== 'string') throw new Error('Invalid refresh token');
    const user = await User.findById(payload.sub);
    const tokenHash = hashToken(token);
    const session = user?.refreshSessions.find((item: any) => item.tokenHash === tokenHash && item.expiresAt > new Date());
    if (!user || !session) {
      res.clearCookie('roomigo_refresh', { ...cookieOptions, maxAge: undefined });
      return res.status(401).json({ message: 'Session expired. Please sign in again.' });
    }
    user.refreshSessions = user.refreshSessions.filter((item: any) => item.tokenHash !== tokenHash) as any;
    const refreshToken = issueRefreshToken(user.id);
    user.refreshSessions.push({ tokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + 30 * 86400000) } as any);
    await user.save();
    res.cookie('roomigo_refresh', refreshToken, cookieOptions);
    return res.json({ accessToken: issueAccessToken(user.id) });
  } catch (error) { return next(error); }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const token = req.cookies?.roomigo_refresh;
    if (token) await User.updateOne({ 'refreshSessions.tokenHash': hashToken(token) }, { $pull: { refreshSessions: { tokenHash: hashToken(token) } } });
    res.clearCookie('roomigo_refresh', { ...cookieOptions, maxAge: undefined });
    return res.status(204).end();
  } catch (error) { next(error); }
});

authRouter.post('/logout-all', requireAuth, async (req: AuthRequest, res, next) => {
  try { await User.updateOne({ _id: req.authUserId }, { $set: { refreshSessions: [] } }); res.clearCookie('roomigo_refresh', { ...cookieOptions, maxAge: undefined }); return res.status(204).end(); }
  catch (error) { next(error); }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try { const user = await User.findById(req.authUserId); if (!user) return res.status(404).json({ message: 'Account not found.' }); return res.json({ user: publicUser(user) }); }
  catch (error) { next(error); }
});
