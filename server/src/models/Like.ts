import { Schema, model } from 'mongoose';
const likeSchema = new Schema({ from: { type: Schema.Types.ObjectId, ref: 'User', required: true }, to: { type: Schema.Types.ObjectId, ref: 'User', required: true }, createdAt: { type: Date, default: Date.now } }, { versionKey: false });
likeSchema.index({ from: 1, to: 1 }, { unique: true });
likeSchema.index({ to: 1, createdAt: -1 });
export const Like = model('Like', likeSchema);
