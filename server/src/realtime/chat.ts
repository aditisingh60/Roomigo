import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { clientOrigins, env } from '../config/env.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';

export function attachChatRealtime(server: HttpServer) {
  const io = new Server(server, { cors: { origin: clientOrigins, credentials: true }, maxHttpBufferSize: 1e6 });
  const online = new Map<string, number>();
  io.use((socket, next) => {
    try {
      const raw = socket.handshake.auth?.token;
      const payload = jwt.verify(raw, env.ACCESS_TOKEN_SECRET) as jwt.JwtPayload;
      if (typeof payload.sub !== 'string') throw new Error('Invalid session');
      socket.data.userId = payload.sub;
      next();
    } catch { next(new Error('Authentication required')); }
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId as string;
    socket.join(`user:${userId}`);
    online.set(userId, (online.get(userId) ?? 0) + 1);
    const user = await User.findById(userId).select('name');
    io.emit('presence:update', { userId, name: user?.name, online: true });
    const conversations = await Conversation.find({ members: userId }).select('_id members');
    const members = new Set<string>();
    for (const conversation of conversations) {
      socket.join(`conversation:${conversation.id}`);
      conversation.members.forEach((member) => members.add(String(member)));
    }
    for (const member of members) if (online.has(member)) socket.emit('presence:update', { userId: member, online: true });

    socket.on('conversation:join', async (input) => {
      const parsed = z.object({ conversationId: z.string().regex(/^[a-f\d]{24}$/i) }).safeParse(input);
      if (!parsed.success) return;
      if (await Conversation.exists({ _id: parsed.data.conversationId, members: userId })) socket.join(`conversation:${parsed.data.conversationId}`);
    });

    socket.on('message:send', async (input, ack) => {
      const parsed = z.object({ conversationId: z.string().regex(/^[a-f\d]{24}$/i), text: z.string().trim().max(4000).default(''), imageUrl: z.string().url().max(2048).optional() }).safeParse(input);
      if (!parsed.success || (!parsed.data.text && !parsed.data.imageUrl)) { ack?.({ error: 'Message content is required.' }); return; }
      const conversation = await Conversation.findOne({ _id: parsed.data.conversationId, members: userId });
      if (!conversation) { ack?.({ error: 'Conversation not found.' }); return; }
      const message = await Message.create({ conversation: conversation._id, sender: userId, text: parsed.data.text, imageUrl: parsed.data.imageUrl, readBy: [userId] });
      conversation.lastMessageAt = message.createdAt;
      await conversation.save();
      const result = { id: message.id, conversationId: String(conversation._id), senderId: userId, text: message.text, imageUrl: message.imageUrl, createdAt: message.createdAt, readBy: [userId] };
      io.to(`conversation:${conversation.id}`).emit('message:new', result);
      ack?.({ message: result });
    });

    socket.on('typing:update', async (input) => {
      const parsed = z.object({ conversationId: z.string().regex(/^[a-f\d]{24}$/i), typing: z.boolean() }).safeParse(input);
      if (!parsed.success || !(await Conversation.exists({ _id: parsed.data.conversationId, members: userId }))) return;
      socket.to(`conversation:${parsed.data.conversationId}`).emit('typing:update', { conversationId: parsed.data.conversationId, userId, typing: parsed.data.typing });
    });

    socket.on('message:read', async (input) => {
      const parsed = z.object({ conversationId: z.string().regex(/^[a-f\d]{24}$/i), messageIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100) }).safeParse(input);
      if (!parsed.success || !(await Conversation.exists({ _id: parsed.data.conversationId, members: userId }))) return;
      await Message.updateMany({ _id: { $in: parsed.data.messageIds }, conversation: parsed.data.conversationId }, { $addToSet: { readBy: userId } });
      socket.to(`conversation:${parsed.data.conversationId}`).emit('message:read', { conversationId: parsed.data.conversationId, messageIds: parsed.data.messageIds, userId, readAt: new Date() });
    });

    socket.on('disconnect', () => {
      const remaining = (online.get(userId) ?? 1) - 1;
      if (remaining <= 0) { online.delete(userId); io.emit('presence:update', { userId, online: false, lastSeen: new Date() }); }
      else online.set(userId, remaining);
    });
  });
  return io;
}
