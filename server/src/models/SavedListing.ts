import { Schema, model } from 'mongoose';
const schema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true }, createdAt: { type: Date, default: Date.now } }, { versionKey: false });
schema.index({ user: 1, listing: 1 }, { unique: true });
export const SavedListing = model('SavedListing', schema);
