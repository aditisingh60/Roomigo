import { Schema, model } from 'mongoose';
const schema = new Schema({ reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true }, listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true }, reason: { type: String, required: true, enum: ['incorrect', 'scam', 'unavailable', 'inappropriate', 'other'] }, details: { type: String, maxlength: 1000, default: '' }, status: { type: String, enum: ['open', 'reviewed', 'dismissed'], default: 'open' } }, { timestamps: true });
schema.index({ reporter: 1, listing: 1, status: 1 });
export const Report = model('Report', schema);
