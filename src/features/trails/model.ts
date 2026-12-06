export interface Trail {
  id: string;
  name: string;
  municipality: 'helsinki' | 'vantaa' | 'espoo';
  location?: readonly [latitude: number, longitude: number] | null;
}

export interface TrailNotifications {
  enabled: boolean;
  morning: boolean;
  maintenance: boolean;
  condition: boolean;
}

export interface SavedTrail {
  trailId: string;
  notifications: TrailNotifications;
}

export interface Preferences {
  version: 1;
  morningTime: string;
  timeZone: string;
  quietStart: string;
  quietEnd: string;
  trails: SavedTrail[];
}

export const STORAGE_KEY = 'antin-ladut.preferences.v1';

export function emptyPreferences(): Preferences {
  return {
    version: 1,
    morningTime: '07:00',
    timeZone: deviceTimeZone(),
    quietStart: '22:00',
    quietEnd: '07:00',
    trails: [],
  };
}

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Named zones keep DST rules; numeric offsets are not schedule timezones. */
export function isTimeZone(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 64 ||
    (value !== 'UTC' && !value.includes('/')) ||
    !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(value)
  )
    return false;
  try {
    new Intl.DateTimeFormat('fi-FI', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function deviceTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isTimeZone(zone) ? zone : 'Europe/Helsinki';
}

export function updateSchedule(
  preferences: Preferences,
  patch: Partial<Pick<Preferences, 'morningTime' | 'quietStart' | 'quietEnd'>>,
  zone = deviceTimeZone(),
): Preferences {
  if (!isTimeZone(zone)) throw new Error('Invalid schedule timezone');
  return {
    ...preferences,
    ...patch,
    timeZone: new Intl.DateTimeFormat('fi-FI', {
      timeZone: zone,
    }).resolvedOptions().timeZone,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Local storage is an external input: validate it before using it. */
export function parsePreferences(
  raw: string,
  knownIds: ReadonlySet<string>,
): Preferences {
  const data: unknown = JSON.parse(raw);
  if (
    !isRecord(data) ||
    data.version !== 1 ||
    !isTime(data.morningTime) ||
    !Array.isArray(data.trails)
  ) {
    throw new Error('Invalid preferences');
  }
  const timeZone =
    data.timeZone === undefined ? 'Europe/Helsinki' : data.timeZone;
  if (!isTimeZone(timeZone)) throw new Error('Invalid schedule timezone');
  const quietStart = data.quietStart === undefined ? '22:00' : data.quietStart;
  const quietEnd = data.quietEnd === undefined ? '07:00' : data.quietEnd;
  if (!isTime(quietStart) || !isTime(quietEnd))
    throw new Error('Invalid quiet hours');
  const seen = new Set<string>();
  const trails: SavedTrail[] = [];
  for (const item of data.trails) {
    if (
      !isRecord(item) ||
      typeof item.trailId !== 'string' ||
      !isRecord(item.notifications)
    ) {
      throw new Error('Invalid saved trail');
    }
    const n = item.notifications;
    if (
      typeof n.enabled !== 'boolean' ||
      typeof n.morning !== 'boolean' ||
      typeof n.maintenance !== 'boolean' ||
      typeof n.condition !== 'boolean'
    ) {
      throw new Error('Invalid notification settings');
    }
    if (!knownIds.has(item.trailId) || seen.has(item.trailId)) continue;
    seen.add(item.trailId);
    trails.push({
      trailId: item.trailId,
      notifications: {
        enabled: n.enabled,
        morning: n.morning,
        maintenance: n.maintenance,
        condition: n.condition,
      },
    });
  }
  return {
    version: 1,
    morningTime: data.morningTime,
    timeZone: new Intl.DateTimeFormat('fi-FI', { timeZone }).resolvedOptions()
      .timeZone,
    quietStart,
    quietEnd,
    trails,
  };
}

export function addTrail(
  preferences: Preferences,
  trailId: string,
): Preferences {
  if (preferences.trails.some((trail) => trail.trailId === trailId))
    return preferences;
  return {
    ...preferences,
    trails: [
      ...preferences.trails,
      {
        trailId,
        notifications: {
          enabled: true,
          morning: true,
          maintenance: true,
          condition: true,
        },
      },
    ],
  };
}

export function removeTrail(
  preferences: Preferences,
  trailId: string,
): Preferences {
  return {
    ...preferences,
    trails: preferences.trails.filter((trail) => trail.trailId !== trailId),
  };
}

export function updateNotifications(
  preferences: Preferences,
  trailId: string,
  patch: Partial<TrailNotifications>,
): Preferences {
  return {
    ...preferences,
    trails: preferences.trails.map((trail) =>
      trail.trailId === trailId
        ? { ...trail, notifications: { ...trail.notifications, ...patch } }
        : trail,
    ),
  };
}

export function restoreTrail(
  preferences: Preferences,
  trail: SavedTrail,
  index: number,
): Preferences {
  if (preferences.trails.some((item) => item.trailId === trail.trailId))
    return preferences;
  const trails = [...preferences.trails];
  trails.splice(index, 0, trail);
  return { ...preferences, trails };
}

export function morningTrailCount(preferences: Preferences): number {
  return preferences.trails.filter(
    ({ notifications: n }) => n.enabled && n.morning,
  ).length;
}

export function matchesSearch(trail: Trail, query: string): boolean {
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('fi');
  const haystack = normalize(`${trail.name} ${trail.municipality}`);
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
