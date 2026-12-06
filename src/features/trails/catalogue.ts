import data from './data/catalogue.json';
import locations from './data/locations.json';
import { parseTrailLocation } from './ordering';
import type { Trail } from './model';

export const trails: Trail[] = data.trails.map((trail) => {
  if (
    trail.municipality !== 'helsinki' &&
    trail.municipality !== 'vantaa' &&
    trail.municipality !== 'espoo'
  ) {
    throw new Error(`Unknown municipality for trail ${trail.id}`);
  }
  return {
    ...trail,
    municipality: trail.municipality,
    location: parseTrailLocation(
      (locations.locations as Record<string, unknown>)[trail.id],
    ),
  };
});

export const trailById = new Map(trails.map((trail) => [trail.id, trail]));
export const knownTrailIds = new Set(trailById.keys());
export const catalogueRetrievedOn = data.retrievedOn;
export const locationsRetrievedOn = locations.retrievedOn;

export function cityName(municipality: Trail['municipality']): string {
  return { helsinki: 'Helsinki', vantaa: 'Vantaa', espoo: 'Espoo' }[
    municipality
  ];
}
