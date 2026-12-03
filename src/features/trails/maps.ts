export type MapPoint = [number, number]; // Leaflet order: latitude, longitude.
export interface TrailMapData {
  location: MapPoint;
  lipasId: number | null;
  lines: MapPoint[][];
  routeUnavailable: boolean;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Virheellinen karttatieto.');
  return value as Record<string, unknown>;
}

function point(value: unknown): MapPoint {
  if (!Array.isArray(value) || value.length < 2)
    throw new Error('Virheellinen sijainti.');
  const [lon, lat] = value;
  if (
    typeof lon !== 'number' ||
    typeof lat !== 'number' ||
    !Number.isFinite(lon) ||
    !Number.isFinite(lat) ||
    lon < 19 ||
    lon > 33 ||
    lat < 59 ||
    lat > 71
  )
    throw new Error('Virheellinen sijainti.');
  return [lat, lon];
}

export function parseMapLocation(
  value: unknown,
  trailId: string,
): Pick<TrailMapData, 'location' | 'lipasId'> {
  const unit = object(value);
  if (String(unit.id) !== trailId) throw new Error('Väärän ladun karttatieto.');
  const location = object(unit.location);
  if (location.type !== 'Point') throw new Error('Ladun sijainti puuttuu.');
  const identifiers = Array.isArray(unit.identifiers) ? unit.identifiers : [];
  const linked = identifiers.find(
    (item: unknown) =>
      item &&
      typeof item === 'object' &&
      'namespace' in item &&
      item.namespace === 'lipas',
  );
  const rawId =
    linked && typeof linked === 'object' && 'value' in linked
      ? String(linked.value)
      : '';
  return {
    location: point(location.coordinates),
    lipasId: /^[1-9]\d{0,8}$/.test(rawId) ? Number(rawId) : null,
  };
}

export function parseRouteLines(
  value: unknown,
  expectedId: number,
): MapPoint[][] {
  const site = object(value);
  if (site['lipas-id'] !== expectedId)
    throw new Error('Väärän ladun reittitieto.');
  if (!['active', 'out-of-service-temporarily'].includes(String(site.status)))
    return [];
  const collection = object(object(site.location).geometries);
  if (
    collection.type !== 'FeatureCollection' ||
    !Array.isArray(collection.features) ||
    collection.features.length > 1000
  )
    throw new Error('Virheellinen reittitieto.');
  const lines: MapPoint[][] = [];
  let vertices = 0;
  for (const raw of collection.features) {
    const geometry = object(object(raw).geometry);
    if (!['LineString', 'MultiLineString'].includes(String(geometry.type)))
      continue;
    if (!Array.isArray(geometry.coordinates))
      throw new Error('Virheellinen reitti.');
    const parts =
      geometry.type === 'LineString'
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const part of parts) {
      if (!Array.isArray(part) || part.length < 2)
        throw new Error('Virheellinen reitti.');
      vertices += part.length;
      if (vertices > 50_000 || lines.length >= 1000)
        throw new Error('Reittitieto on liian suuri.');
      lines.push(part.map(point));
    }
  }
  return lines;
}

const cache = new Map<string, { until: number; data: TrailMapData }>();
async function get(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error('Karttatietoja ei juuri nyt saada.');
  return response.json();
}

export async function fetchTrailMap(
  trailId: string,
  signal: AbortSignal,
): Promise<TrailMapData> {
  if (!/^\d{1,12}$/.test(trailId)) throw new Error('Virheellinen latu.');
  const saved = cache.get(trailId);
  if (saved && saved.until > Date.now()) return saved.data;
  const base = parseMapLocation(
    await get(`https://api.hel.fi/servicemap/v2/unit/${trailId}/`, signal),
    trailId,
  );
  let lines: MapPoint[][] = [];
  let routeUnavailable = false;
  if (base.lipasId) {
    try {
      lines = parseRouteLines(
        await get(
          `https://api.lipas.fi/v2/sports-sites/${base.lipasId}`,
          signal,
        ),
        base.lipasId,
      );
    } catch {
      // A route timeout still leaves a usable city location. The caller ignores
      // results after unmount, so closing the dialog cannot update its state.
      routeUnavailable = true;
    }
  }
  const data = { ...base, lines, routeUnavailable };
  if (!routeUnavailable)
    cache.set(trailId, { until: Date.now() + 30 * 60_000, data });
  return data;
}
