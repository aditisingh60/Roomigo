export type CompatibilityProfile = {
  smoking?: string | null; drinking?: string | null; sleepSchedule?: string | null; cleanliness?: string | null; pets?: string | null;
  minBudget?: number | null; maxBudget?: number | null; currency?: string | null; moveInDate?: string | null;
  location?: { type?: string | null; coordinates?: number[] } | null;
};

const LIFESTYLE_FIELDS: (keyof CompatibilityProfile)[] = ['smoking', 'drinking', 'sleepSchedule', 'cleanliness', 'pets'];
const RADIUS_METERS = 100_000;
const EARTH_RADIUS_METERS = 6_371_000;

function haversine(a?: [number, number], b?: [number, number]) {
  if (!a || !b) return null;
  const toRad = (deg: number) => deg * Math.PI / 180;
  const dLat = toRad(b[1] - a[1]), dLon = toRad(b[0] - a[0]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/**
 * Deterministic 0–100 score. Weights: lifestyle 40, budget overlap 25,
 * location proximity 20, and move-in date closeness 15. Missing dimensions
 * are omitted and remaining weights are renormalized. Budget ranges compare
 * only when currency codes match; no implicit FX conversion is performed.
 */
export function calculateCompatibility(a: CompatibilityProfile, b: CompatibilityProfile): number {
  const dimensions: { weight: number; score: number }[] = [];
  const lifestyle = LIFESTYLE_FIELDS.filter((field) => a[field] && b[field]);
  if (lifestyle.length) dimensions.push({ weight: 40, score: lifestyle.filter((field) => a[field] === b[field]).length / lifestyle.length });

  if (typeof a.minBudget === 'number' && typeof a.maxBudget === 'number' && typeof b.minBudget === 'number' && typeof b.maxBudget === 'number' && a.currency && a.currency === b.currency) {
    const lo = Math.max(a.minBudget, b.minBudget), hi = Math.min(a.maxBudget, b.maxBudget);
    const span = Math.max(a.maxBudget - a.minBudget, b.maxBudget - b.minBudget, 1);
    dimensions.push({ weight: 25, score: hi < lo ? 0 : Math.min(1, (hi - lo || (a.minBudget === b.minBudget ? 1 : 0)) / span) });
  }

  const aCoordinates = a.location?.coordinates, bCoordinates = b.location?.coordinates;
  const distance = aCoordinates?.length === 2 && bCoordinates?.length === 2 ? haversine(aCoordinates as [number, number], bCoordinates as [number, number]) : null;
  if (distance !== null) dimensions.push({ weight: 20, score: Math.max(0, 1 - distance / RADIUS_METERS) });

  if (a.moveInDate && b.moveInDate) {
    const days = Math.abs(Date.parse(a.moveInDate) - Date.parse(b.moveInDate)) / 86_400_000;
    if (Number.isFinite(days)) dimensions.push({ weight: 15, score: Math.max(0, 1 - days / 90) });
  }

  const weight = dimensions.reduce((sum, item) => sum + item.weight, 0);
  if (!weight) return 0;
  return Math.round(100 * dimensions.reduce((sum, item) => sum + item.weight * item.score, 0) / weight);
}
