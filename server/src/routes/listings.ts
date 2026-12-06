import { Router } from 'express';
import { z } from 'zod';
import { Listing } from '../models/Listing.js';
import { SavedListing } from '../models/SavedListing.js';
import { Report } from '../models/Report.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const listingsRouter = Router();
const idSchema = z.string().regex(/^[a-f\d]{24}$/i);
const createSchema = z.object({ title: z.string().trim().min(5).max(140), description: z.string().max(3000).default(''), rent: z.coerce.number().positive(), deposit: z.coerce.number().nonnegative().default(0), currency: z.string().length(3), locationLabel: z.string().min(2).max(240), city: z.string().max(120).default(''), country: z.string().max(120).default(''), placeId: z.string().max(200).default(''), coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]), photos: z.array(z.string().url().max(2048)).max(12).default([]), amenities: z.array(z.string().trim().min(1).max(60)).max(30).default([]), roomType: z.enum(['Private room', 'Shared room', 'Entire place']), bedrooms: z.coerce.number().int().min(0).max(20).default(1), bathrooms: z.coerce.number().int().min(0).max(20).default(1), availableFrom: z.coerce.date() }).strict();
const querySchema = z.object({ longitude: z.coerce.number().min(-180).max(180).optional(), latitude: z.coerce.number().min(-90).max(90).optional(), radiusKm: z.coerce.number().min(1).max(100).default(25), q: z.string().max(120).optional(), minRent: z.coerce.number().nonnegative().optional(), maxRent: z.coerce.number().positive().optional(), currency: z.string().length(3).optional(), roomType: z.enum(['Private room', 'Shared room', 'Entire place']).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(20) });
const listingView = (listing: any) => ({ id: listing.id, owner: listing.owner?.id || listing.owner, ownerName: listing.owner?.name || '', title: listing.title, description: listing.description, rent: listing.rent, deposit: listing.deposit, currency: listing.currency, locationLabel: listing.locationLabel, city: listing.city, country: listing.country, placeId: listing.placeId, coordinates: listing.location?.coordinates, photos: listing.photos, amenities: listing.amenities, roomType: listing.roomType, bedrooms: listing.bedrooms, bathrooms: listing.bathrooms, availableFrom: listing.availableFrom, createdAt: listing.createdAt });

listingsRouter.get('/', async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const filter: any = { status: 'available' };
    if (query.longitude !== undefined && query.latitude !== undefined) filter.location = { $near: { $geometry: { type: 'Point', coordinates: [query.longitude, query.latitude] }, $maxDistance: query.radiusKm * 1000 } };
    else if (query.q) filter.locationLabel = { $regex: query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (query.minRent !== undefined) filter.rent = { ...filter.rent, $gte: query.minRent };
    if (query.maxRent !== undefined) filter.rent = { ...filter.rent, $lte: query.maxRent };
    if (query.currency) filter.currency = query.currency.toUpperCase();
    if (query.roomType) filter.roomType = query.roomType;
    const countFilter = { ...filter };
    if (countFilter.location?.$near) countFilter.location = { $geoWithin: { $centerSphere: [[query.longitude, query.latitude], query.radiusKm / 6378.1] } };
    const [docs, total] = await Promise.all([Listing.find(filter).populate('owner', 'name').skip((query.page - 1) * query.limit).limit(query.limit), Listing.countDocuments(countFilter)]);
    return res.json({ items: docs.map(listingView), page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) });
  } catch (error) { return next(error); }
});

listingsRouter.post('/', requireAuth, async (req: AuthRequest, res, next) => {
  try { const data = createSchema.parse(req.body); const listing = await Listing.create({ ...data, owner: req.authUserId, location: { type: 'Point', coordinates: data.coordinates } }); await listing.populate('owner', 'name'); return res.status(201).json({ listing: listingView(listing) }); }
  catch (error) { return next(error); }
});

listingsRouter.get('/saved', requireAuth, async (req: AuthRequest, res, next) => {
  try { const saved = await SavedListing.find({ user: req.authUserId }).sort({ createdAt: -1 }).populate({ path: 'listing', populate: { path: 'owner', select: 'name' } }); return res.json({ items: saved.filter((item: any) => item.listing).map((item: any) => listingView(item.listing)) }); }
  catch (error) { return next(error); }
});

listingsRouter.get('/:listingId', async (req, res, next) => {
  try { const id = idSchema.parse(req.params.listingId); const listing = await Listing.findOne({ _id: id, status: 'available' }).populate('owner', 'name'); if (!listing) return res.status(404).json({ message: 'Listing not found.' }); return res.json({ listing: listingView(listing) }); }
  catch (error) { return next(error); }
});

listingsRouter.post('/:listingId/save', requireAuth, async (req: AuthRequest, res, next) => {
  try { const listingId = idSchema.parse(req.params.listingId); if (!(await Listing.exists({ _id: listingId, status: 'available' }))) return res.status(404).json({ message: 'Listing not found.' }); await SavedListing.updateOne({ user: req.authUserId, listing: listingId }, { $setOnInsert: { user: req.authUserId, listing: listingId } }, { upsert: true }); return res.status(204).end(); }
  catch (error) { return next(error); }
});

listingsRouter.delete('/:listingId/save', requireAuth, async (req: AuthRequest, res, next) => {
  try { const listingId = idSchema.parse(req.params.listingId); await SavedListing.deleteOne({ user: req.authUserId, listing: listingId }); return res.status(204).end(); }
  catch (error) { return next(error); }
});

listingsRouter.post('/:listingId/report', requireAuth, async (req: AuthRequest, res, next) => {
  try { const listingId = idSchema.parse(req.params.listingId); const body = z.object({ reason: z.enum(['incorrect', 'scam', 'unavailable', 'inappropriate', 'other']), details: z.string().max(1000).default('') }).strict().parse(req.body); if (!(await Listing.exists({ _id: listingId }))) return res.status(404).json({ message: 'Listing not found.' }); await Report.create({ reporter: req.authUserId, listing: listingId, ...body }); return res.status(201).json({ submitted: true }); }
  catch (error) { return next(error); }
});
