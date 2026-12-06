import { Schema, model } from 'mongoose';
const matchSchema = new Schema({ users: { type: [Schema.Types.ObjectId], ref: 'User', required: true }, status: { type: String, enum: ['active', 'unmatched'], default: 'active' }, createdAt: { type: Date, default: Date.now }, updatedAt: { type: Date, default: Date.now } }, { versionKey: false });
matchSchema.index({ users: 1 }, { unique: true });
matchSchema.index({ users: 1, status: 1, createdAt: -1 });
export const Match = model('Match', matchSchema);
