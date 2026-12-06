import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { Match } from '../models/Match.js';
import { Listing } from '../models/Listing.js';
import { Shortlist } from '../models/Shortlist.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const chatRouter = Router();
const id = z.string().regex(/^[a-f\d]{24}$/i);
const viewConversation = (doc: any, currentUserId: string) => ({ id: String(doc._id || doc.id), type: doc.type, title: doc.title, listingId: doc.listing?._id ? String(doc.listing._id) : (doc.listing?.toString?.() || doc.listing), listing: doc.listing?.title ? { id: String(doc.listing._id), title: doc.listing.title, locationLabel: doc.listing.locationLabel, rent: doc.listing.rent, currency: doc.listing.currency } : undefined, members: (doc.members || []).map((member: any) => ({ id: member.id || String(member._id), name: member.name, profile: member.profile })), participant: doc.type === 'group' ? { id: String(doc._id || doc.id), name: doc.title || 'Roomigo group', location: doc.listing?.locationLabel } : (doc.members || []).filter((m: any) => String(m.id || m._id) !== currentUserId).map((m: any) => ({ id: m.id || String(m._id), name: m.name, age: m.profile?.age, image: m.profile?.profilePic, location: m.profile?.preferredLocality || m.profile?.preferredCity }))[0], lastMessageText: doc.lastMessage?.text || '', lastMessageTime: doc.lastMessage?.createdAt || doc.lastMessageAt, unreadCount: doc.unreadCount || 0 });

chatRouter.get('/conversations', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const matches = await Match.find({ users: req.authUserId, status: 'active' });
    for (const match of matches) {
      const members = match.users as Types.ObjectId[];
      await Conversation.updateOne({ matchId: match._id }, { $setOnInsert: { type: 'direct', members, matchId: match._id } }, { upsert: true });
    }
    const docs = await Conversation.find({ members: req.authUserId }).sort({ lastMessageAt: -1 }).populate('members', 'name profile').populate('listing', 'title locationLabel rent currency').lean();
    const ids = docs.map((doc: any) => doc._id);
    const userObjectId = new Types.ObjectId(req.authUserId!);
    const [latest, unread] = await Promise.all([
      Message.aggregate([{ $match: { conversation: { $in: ids } } }, { $sort: { createdAt: -1 } }, { $group: { _id: '$conversation', text: { $first: '$text' }, createdAt: { $first: '$createdAt' } } }]),
      Message.aggregate([{ $match: { conversation: { $in: ids }, sender: { $ne: userObjectId }, readBy: { $nin: [userObjectId] } } }, { $group: { _id: '$conversation', count: { $sum: 1 } } }]),
    ]);
    const byConversation = new Map(latest.map((message: any) => [String(message._id), message]));
    const unreadByConversation = new Map(unread.map((item: any) => [String(item._id), item.count]));
    return res.json({ items: docs.map((doc: any) => viewConversation({ ...doc, unreadCount: unreadByConversation.get(String(doc._id)) || 0, lastMessage: byConversation.get(String(doc._id)) }, req.authUserId!)) });
  } catch (error) { return next(error); }
});

chatRouter.get('/conversations/:conversationId/messages', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const conversationId = id.parse(req.params.conversationId);
    const conversation = await Conversation.findOne({ _id: conversationId, members: req.authUserId });
    if (!conversation) return res.status(404).json({ message: 'Conversation not found.' });
    const limit = z.coerce.number().int().min(1).max(100).catch(40).parse(req.query.limit);
    const docs = await Message.find({ conversation: conversationId }).sort({ createdAt: -1 }).limit(limit).populate('sender', 'name').lean();
    return res.json({ items: docs.reverse().map((doc: any) => ({ id: String(doc._id), senderId: String(doc.sender._id), senderName: doc.sender.name, text: doc.text, imageUrl: doc.imageUrl, createdAt: doc.createdAt, readBy: doc.readBy.map(String) })) });
  } catch (error) { return next(error); }
});

chatRouter.post('/groups', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({ listingId: id, participantIds: z.array(id).min(1).max(3), title: z.string().max(140).optional() }).strict().parse(req.body);
    if (new Set(body.participantIds).size !== body.participantIds.length || body.participantIds.includes(req.authUserId!)) return res.status(400).json({ message: 'Choose up to three different matches.' });
    const listing = await Listing.findOne({ _id: body.listingId, status: 'available' });
    if (!listing) return res.status(404).json({ message: 'Listing is unavailable.' });
    for (const participantId of body.participantIds) if (!(await Match.exists({ users: { $all: [req.authUserId, participantId] }, status: 'active' }))) return res.status(403).json({ message: 'Group members must be your active matches.' });
    const members = [req.authUserId!, ...body.participantIds].map((value) => new Types.ObjectId(value));
    const conversation = await Conversation.create({ type: 'group', members, listing: listing._id, title: body.title || listing.title });
    await conversation.populate('members', 'name profile');
    return res.status(201).json({ conversation: viewConversation(conversation, req.authUserId!) });
  } catch (error) { return next(error); }
});

chatRouter.get('/conversations/:conversationId/shortlist', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const conversationId = id.parse(req.params.conversationId);
    const conversation = await Conversation.findOne({ _id: conversationId, members: req.authUserId, type: 'group', listing: { $exists: true } });
    if (!conversation) return res.status(404).json({ message: 'Listing group not found.' });
    const shortlist = await Shortlist.findOne({ conversation: conversationId }).lean();
    return res.json({ shortlist });
  } catch (error) { return next(error); }
});

chatRouter.post('/conversations/:conversationId/shortlist', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const conversationId = id.parse(req.params.conversationId);
    const conversation = await Conversation.findOne({ _id: conversationId, members: req.authUserId, type: 'group', listing: { $exists: true } });
    if (!conversation) return res.status(404).json({ message: 'Listing group not found.' });
    if (!conversation.listing) return res.status(400).json({ message: 'This group is not linked to a listing.' });
    let shortlist = await Shortlist.findOne({ conversation: conversationId });
    if (!shortlist) shortlist = await Shortlist.create({ conversation: conversation._id, listing: conversation.listing, members: conversation.members });
    return res.json({ shortlist });
  } catch (error) { return next(error); }
});

chatRouter.patch('/shortlists/:shortlistId', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const shortlistId = id.parse(req.params.shortlistId);
    const body = z.object({ viewingAt: z.string().datetime().optional(), rentSplits: z.array(z.object({ userId: id, amount: z.coerce.number().nonnegative() })).min(2).max(4).optional() }).strict().parse(req.body);
    const shortlist = await Shortlist.findOne({ _id: shortlistId, members: req.authUserId, status: 'planning' });
    if (!shortlist) return res.status(404).json({ message: 'Shortlist not found.' });
    if (body.viewingAt) {
      const scheduledAt = new Date(body.viewingAt);
      if (scheduledAt <= new Date()) return res.status(400).json({ message: 'Viewing time must be in the future.' });
      shortlist.viewings.push({ proposedBy: new Types.ObjectId(req.authUserId!), scheduledAt, status: 'proposed' } as any);
    }
    if (body.rentSplits) {
      const allowed = new Set(shortlist.members.map(String));
      if (body.rentSplits.length !== shortlist.members.length || body.rentSplits.some((split) => !allowed.has(split.userId)) || new Set(body.rentSplits.map((split) => split.userId)).size !== body.rentSplits.length) return res.status(400).json({ message: 'A unique rent share is required for every group member.' });
      const listing = await Listing.findById(shortlist.listing);
      if (!listing || Math.abs(body.rentSplits.reduce((sum, split) => sum + split.amount, 0) - listing.rent) > 0.01) return res.status(400).json({ message: 'Rent splits must add up to the full monthly rent.' });
      shortlist.rentSplits = body.rentSplits.map((split) => ({ user: new Types.ObjectId(split.userId), amount: split.amount })) as any;
    }
    await shortlist.save();
    return res.json({ shortlist });
  } catch (error) { return next(error); }
});

chatRouter.post('/shortlists/:shortlistId/confirm', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const shortlistId = id.parse(req.params.shortlistId);
    const shortlist = await Shortlist.findOne({ _id: shortlistId, members: req.authUserId, status: 'planning' });
    if (!shortlist) return res.status(404).json({ message: 'Shortlist not found.' });
    if (!shortlist.confirmedBy.some((user) => String(user) === req.authUserId)) shortlist.confirmedBy.push(new Types.ObjectId(req.authUserId!));
    const complete = shortlist.members.every((user) => shortlist.confirmedBy.some((confirmed) => String(confirmed) === String(user)));
    if (complete) { shortlist.status = 'moving_in'; await Listing.updateOne({ _id: shortlist.listing, status: 'available' }, { $set: { status: 'taken' } }); }
    await shortlist.save();
    return res.json({ shortlist, allConfirmed: complete });
  } catch (error) { return next(error); }
});
