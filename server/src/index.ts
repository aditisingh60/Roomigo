import mongoose from 'mongoose';
import { createServer } from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { attachChatRealtime } from './realtime/chat.js';

try {
  await mongoose.connect(env.MONGODB_URI);
  const server = createServer(app);
  attachChatRealtime(server);
  server.listen(env.PORT, () => console.info(`Roomigo API listening on port ${env.PORT}`));
} catch (error) {
  console.error('Could not connect to MongoDB', error);
  process.exit(1);
}
