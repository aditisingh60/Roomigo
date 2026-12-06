import mongoose, { Schema } from 'mongoose';

const refreshSessionSchema = new Schema({
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const profileSchema = new Schema({
  profilePic: { type: String, default: '' },
  age: Number, gender: String, occupationType: String, institution: String, occupation: String, bio: String,
  smoking: String, drinking: String, sleepSchedule: String, cleanliness: String, pets: String,
  bhk: String, bedroomType: String, bathroomType: String, furnishing: String,
  preferredCity: String, preferredLocality: String, minBudget: Number, maxBudget: Number, currency: { type: String, default: 'INR' }, moveInDate: String,
  preferredLocations: [{ placeId: String, label: String, city: String, region: String, country: String, currency: String, coordinates: { type: [Number], default: undefined } }],
  location: { type: new Schema({ type: { type: String, enum: ['Point'], required: true }, coordinates: { type: [Number], required: true } }, { _id: false }), default: undefined },
}, { _id: false, strict: true });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  emailVerifiedAt: Date,
  onboardingCompleted: { type: Boolean, default: false },
  profile: { type: profileSchema, default: () => ({}) },
  refreshSessions: { type: [refreshSessionSchema], default: [] },
}, { timestamps: true, versionKey: false });

userSchema.index({ 'profile.location': '2dsphere' });

export type UserDocument = mongoose.InferSchemaType<typeof userSchema> & mongoose.Document;
export const User = mongoose.model('User', userSchema);
