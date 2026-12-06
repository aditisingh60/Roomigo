import { Schema, model } from 'mongoose';
const shortlistSchema = new Schema({
  conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
  members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  viewings: [{ proposedBy: { type: Schema.Types.ObjectId, ref: 'User' }, scheduledAt: Date, status: { type: String, enum: ['proposed', 'confirmed', 'cancelled'], default: 'proposed' } }],
  rentSplits: [{ user: { type: Schema.Types.ObjectId, ref: 'User' }, amount: { type: Number, min: 0 } }],
  confirmedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  status: { type: String, enum: ['planning', 'moving_in', 'cancelled'], default: 'planning' },
}, { timestamps: true, versionKey: false });
shortlistSchema.index({ conversation: 1, listing: 1 }, { unique: true });
export const Shortlist = model('Shortlist', shortlistSchema);
