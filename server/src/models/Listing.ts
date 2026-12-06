import { Schema, model } from 'mongoose';
const listingSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 140 }, description: { type: String, trim: true, maxlength: 3000, default: '' },
  rent: { type: Number, required: true, min: 0 }, deposit: { type: Number, min: 0, default: 0 }, currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  locationLabel: { type: String, required: true, maxlength: 240 }, city: { type: String, maxlength: 120, default: '' }, country: { type: String, maxlength: 120, default: '' }, placeId: { type: String, maxlength: 200, default: '' },
  location: { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], required: true } },
  photos: { type: [String], default: [] }, amenities: { type: [String], default: [] }, roomType: { type: String, required: true, enum: ['Private room', 'Shared room', 'Entire place'] }, bedrooms: { type: Number, min: 0, default: 1 }, bathrooms: { type: Number, min: 0, default: 1 }, availableFrom: { type: Date, required: true }, status: { type: String, enum: ['available', 'taken'], default: 'available', index: true },
}, { timestamps: true, versionKey: false });
listingSchema.index({ location: '2dsphere' });
listingSchema.index({ status: 1, currency: 1, rent: 1, createdAt: -1 });
export const Listing = model('Listing', listingSchema);
