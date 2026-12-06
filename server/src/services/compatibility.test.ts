import { describe, expect, it } from 'vitest';
import { calculateCompatibility } from './compatibility.js';

describe('calculateCompatibility', () => {
  it('is deterministic and gives identical complete profiles a full score', () => {
    const profile = { smoking: 'No', drinking: 'No', sleepSchedule: 'Early bird', cleanliness: 'Clean', pets: 'Yes', minBudget: 1000, maxBudget: 2000, currency: 'USD', moveInDate: '2027-01-01', location: { coordinates: [-122.4, 37.7] as [number, number] } };
    expect(calculateCompatibility(profile, profile)).toBe(100);
    expect(calculateCompatibility(profile, profile)).toBe(100);
  });

  it('does not compare budget ranges across currencies', () => {
    const a = { minBudget: 1000, maxBudget: 2000, currency: 'USD' };
    const b = { minBudget: 1000, maxBudget: 2000, currency: 'INR' };
    expect(calculateCompatibility(a, b)).toBe(0);
  });

  it('reduces compatibility as move dates and locations diverge', () => {
    const nearby = { location: { coordinates: [-122.4, 37.7] as [number, number] }, moveInDate: '2027-01-01' };
    const far = { location: { coordinates: [2.35, 48.86] as [number, number] }, moveInDate: '2027-06-01' };
    expect(calculateCompatibility(nearby, nearby)).toBe(100);
    expect(calculateCompatibility(nearby, far)).toBeLessThan(20);
  });

  it('renormalizes weights when profile dimensions are missing', () => {
    expect(calculateCompatibility({ smoking: 'No' }, { smoking: 'No' })).toBe(100);
    expect(calculateCompatibility({}, {})).toBe(0);
  });
});
