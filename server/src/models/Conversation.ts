import { Schema, model } from 'mongoose';
const conversationSchema = new Schema({
  type: { type: String, enum: ['direct', 'group'], required: true },
  members: { type: [Schema.Types.ObjectId], ref: 'User', required: true },
  matchId: { type: Schema.Types.ObjectId, ref: 'Match' },
  listing: { type: Schema.Types.ObjectId, ref: 'Listing' },
  title: { type: String, maxlength: 140, default: '' },
  lastMessageAt: { type: Date, default: Date.now },
}, { timestamps: true, versionKey: false });
conversationSchema.index({ members: 1, lastMessageAt: -1 });
conversationSchema.index({ matchId: 1 }, { unique: true, sparse: true });
export const Conversation = model('Conversation', conversationSchema);
