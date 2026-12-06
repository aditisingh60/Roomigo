import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';

export const placesRouter = Router();
const querySchema = z.object({ q: z.string().trim().min(2).max(120) });

placesRouter.get('/autocomplete', async (req, res, next) => {
  try {
    const { q } = querySchema.parse(req.query);
    if (!env.MAPBOX_ACCESS_TOKEN) return res.status(503).json({ message: 'Place search is not configured.' });
    const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json`);
    url.searchParams.set('access_token', env.MAPBOX_ACCESS_TOKEN);
    url.searchParams.set('autocomplete', 'true');
    url.searchParams.set('types', 'place,locality,neighborhood,region');
    url.searchParams.set('limit', '6');
    const response = await fetch(url);
    if (!response.ok) return res.status(502).json({ message: 'Place search is temporarily unavailable.' });
    const data = await response.json() as any;
    const features = (data.features ?? []).map((item: any) => {
      const context = item.context ?? [];
      const get = (prefix: string) => context.find((part: any) => part.id.startsWith(prefix))?.text;
      const countryContext = context.find((part: any) => part.id.startsWith('country'));
      const countryCode = countryContext?.short_code?.toUpperCase();
      const currencies: Record<string, string> = { IN: 'INR', US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', SG: 'SGD', AE: 'AED', DE: 'EUR', FR: 'EUR', NL: 'EUR', ES: 'EUR', IT: 'EUR', JP: 'JPY' };
      return { placeId: item.id, label: item.place_name, city: item.text, region: get('region'), country: get('country'), currency: currencies[countryCode ?? ''] ?? 'USD', coordinates: item.center };
    });
    return res.json({ features });
  } catch (error) { return next(error); }
});
