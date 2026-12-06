import mongoose from 'mongoose';
import { app } from './app.js';
import { env } from './config/env.js';

try {
  await mongoose.connect(env.MONGODB_URI);
  app.listen(env.PORT, () => console.info(`Roomigo API listening on port ${env.PORT}`));
} catch (error) {
  console.error('Could not connect to MongoDB', error);
  process.exit(1);
}
