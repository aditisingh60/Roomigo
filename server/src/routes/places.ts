import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';

export const placesRouter = Router();
const querySchema = z.object({ q: z.string().trim().min(2).max(120) });
const currencies: Record<string, string> = { IN: 'INR', US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', SG: 'SGD', AE: 'AED', DE: 'EUR', FR: 'EUR', NL: 'EUR', ES: 'EUR', IT: 'EUR', JP: 'JPY' };

async function searchMapbox(query: string) {
  const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`);
  url.searchParams.set('access_token', env.MAPBOX_ACCESS_TOKEN!);
  url.searchParams.set('autocomplete', 'true');
  url.searchParams.set('types', 'place,locality,neighborhood,region');
  url.searchParams.set('limit', '6');
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Place search provider failed.');
  const data = await response.json() as any;
  return (data.features ?? []).map((item: any) => {
    const context = item.context ?? [];
    const get = (prefix: string) => context.find((part: any) => part.id.startsWith(prefix))?.text;
    const countryContext = context.find((part: any) => part.id.startsWith('country'));
    const countryCode = countryContext?.short_code?.toUpperCase();
    return { placeId: item.id, label: item.place_name, city: item.text, region: get('region'), country: get('country'), currency: currencies[countryCode ?? ''] ?? 'USD', coordinates: item.center };
  });
}

async function searchPhoton(query: string) {
  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', '6');
  url.searchParams.set('lang', 'en');
  url.searchParams.append('layer', 'locality');
  url.searchParams.append('layer', 'district');
  url.searchParams.append('layer', 'city');
  url.searchParams.append('layer', 'state');
  url.searchParams.append('layer', 'country');
  const response = await fetch(url, { headers: { 'User-Agent': 'Roomigo/1.0 (location autocomplete)' }, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Place search provider failed.');
  const data = await response.json() as any;
  return (data.features ?? []).map((feature: any) => {
    const place = feature.properties ?? {};
    const city = place.city || place.locality || place.district || place.name;
    const label = [...new Set([place.name, city, place.state, place.country].filter(Boolean))].join(', ');
    const coordinates = feature.geometry?.coordinates;
    return {
      placeId: `photon:${place.osm_type}:${place.osm_id}`,
      label,
      city,
      region: place.state,
      country: place.country,
      currency: currencies[String(place.countrycode ?? '').toUpperCase()] ?? 'USD',
      coordinates,
    };
  }).filter((place: any) => place.placeId !== 'photon:undefined:undefined' && Array.isArray(place.coordinates) && place.coordinates.length === 2);
}

placesRouter.get('/autocomplete', async (req, res, next) => {
  try {
    const { q } = querySchema.parse(req.query);
    if (!env.MAPBOX_ACCESS_TOKEN && env.NODE_ENV === 'production') return res.status(503).json({ message: 'Configure MAPBOX_ACCESS_TOKEN to enable production place search.' });
    const features = env.MAPBOX_ACCESS_TOKEN ? await searchMapbox(q) : await searchPhoton(q);
    return res.json({ features, provider: env.MAPBOX_ACCESS_TOKEN ? 'mapbox' : 'photon' });
  } catch (error) {
    if (error instanceof z.ZodError) return next(error);
    return res.status(502).json({ message: 'Place search is temporarily unavailable. Please try again.' });
  }
});
