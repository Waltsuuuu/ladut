import type { SavedTrail, Trail, Preferences } from './model.ts';
import { reportAge } from './reports.ts';
import type { TrailReport } from './reports.ts';

export const orderLabels = {
  manual: 'Oma järjestys',
  nearest: 'Lähin ensin',
  groomed: 'Viimeksi huollettu',
  condition: 'Paras raportoitu kunto',
};
export type TrailOrder = keyof typeof orderLabels;
export interface FavouriteView {
  order: TrailOrder;
  city: 'all' | Trail['municipality'];
}
export const defaultView: FavouriteView = { order: 'manual', city: 'all' };
export type TrailLocation = readonly [latitude: number, longitude: number];
export interface UserLocation {
  point: TrailLocation;
  accuracy: number;
  timestamp: number;
}
export const LOCATION_FRESH_MS = 10 * 60_000;

export function parseFavouriteView(raw: string | null): FavouriteView {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (
      !value ||
      typeof value !== 'object' ||
      !('order' in value) ||
      typeof value.order !== 'string' ||
      !Object.hasOwn(orderLabels, value.order) ||
      !('city' in value) ||
      typeof value.city !== 'string' ||
      !['all', 'helsinki', 'vantaa', 'espoo'].includes(value.city)
    )
      return { ...defaultView };
    return {
      order: value.order as TrailOrder,
      city: value.city as FavouriteView['city'],
    };
  } catch {
    return { ...defaultView };
  }
}

export function parseTrailLocation(value: unknown): TrailLocation | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [lat, lon] = value;
  return typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= 59 &&
    lat <= 71 &&
    typeof lon === 'number' &&
    Number.isFinite(lon) &&
    lon >= 19 &&
    lon <= 33
    ? [lat, lon]
    : null;
}

export function currentLocation(
  value: UserLocation | null,
  now: number,
): UserLocation | null {
  return value &&
    now - value.timestamp >= -300_000 &&
    now - value.timestamp < LOCATION_FRESH_MS
    ? value
    : null;
}

/** Great-circle distance to the catalogue point, not a road or skiing route. */
export function distanceKm(from: TrailLocation, to: TrailLocation): number {
  const radians = (n: number) => (n * Math.PI) / 180;
  const a =
    Math.sin(radians(to[0] - from[0]) / 2) ** 2 +
    Math.cos(radians(from[0])) *
      Math.cos(radians(to[0])) *
      Math.sin(radians(to[1] - from[1]) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

export function moveTrail(
  preferences: Preferences,
  id: string,
  direction: -1 | 1,
): Preferences {
  const index = preferences.trails.findIndex((t) => t.trailId === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= preferences.trails.length)
    return preferences;
  const trails = [...preferences.trails];
  [trails[index], trails[target]] = [trails[target], trails[index]];
  return { ...preferences, trails };
}

export function reorderTrails(
  trails: SavedTrail[],
  id: string,
  target: number,
): SavedTrail[] {
  const index = trails.findIndex((trail) => trail.trailId === id);
  if (
    index < 0 ||
    !Number.isInteger(target) ||
    target < 0 ||
    target >= trails.length ||
    index === target
  )
    return trails;
  const ordered = [...trails];
  const [trail] = ordered.splice(index, 1);
  ordered.splice(target, 0, trail);
  return ordered;
}

export function dragTarget(centers: readonly number[], y: number): number {
  if (!Number.isFinite(y)) return -1;
  return centers.reduce(
    (nearest, center, index) =>
      nearest < 0 || Math.abs(center - y) < Math.abs(centers[nearest] - y)
        ? index
        : nearest,
    -1,
  );
}

export function visibleFavourites(
  saved: readonly SavedTrail[],
  catalogue: ReadonlyMap<string, Trail>,
  reports: ReadonlyMap<string, TrailReport>,
  view: FavouriteView,
  location: UserLocation | null,
  now: number,
  reportsUnavailable = false,
): SavedTrail[] {
  const position = currentLocation(location, now);
  const rank = (id: string): number => {
    const trail = catalogue.get(id);
    if (view.order === 'nearest')
      return position && trail?.location
        ? distanceKm(position.point, trail.location)
        : Infinity;
    if (reportsUnavailable) return Infinity;
    const report = reports.get(id);
    if (view.order === 'groomed') {
      const maintenance = report?.maintenance;
      return maintenance?.value === 'maintenance_finished' &&
        reportAge(maintenance, now) === 'current'
        ? -Date.parse(maintenance.reportedAt)
        : Infinity;
    }
    if (view.order === 'condition') {
      const condition = report?.condition;
      return condition && reportAge(condition, now) === 'current'
        ? { good: 0, satisfactory: 1, unusable: 2, unknown: Infinity }[
            condition.quality
          ]
        : Infinity;
    }
    return 0;
  };
  return saved
    .filter((t) => {
      const trail = catalogue.get(t.trailId);
      return trail && (view.city === 'all' || trail.municipality === view.city);
    })
    .map((trail) => ({ trail, rank: rank(trail.trailId) }))
    .sort((a, b) => (a.rank === b.rank ? 0 : a.rank < b.rank ? -1 : 1))
    .map((item) => item.trail);
}
