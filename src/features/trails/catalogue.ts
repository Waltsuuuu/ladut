import data from './data/catalogue.json';
import type { Trail } from './model';

export const trails: Trail[] = data.trails.map((trail) => {
  if (
    trail.municipality !== 'helsinki' &&
    trail.municipality !== 'vantaa' &&
    trail.municipality !== 'espoo'
  ) {
    throw new Error(`Unknown municipality for trail ${trail.id}`);
  }
  return { ...trail, municipality: trail.municipality };
});

export const trailById = new Map(trails.map((trail) => [trail.id, trail]));
export const knownTrailIds = new Set(trailById.keys());
export const catalogueRetrievedOn = data.retrievedOn;

export function cityName(municipality: Trail['municipality']): string {
  return { helsinki: 'Helsinki', vantaa: 'Vantaa', espoo: 'Espoo' }[
    municipality
  ];
}
