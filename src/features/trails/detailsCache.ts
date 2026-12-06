import { parseTrailDetails } from './details.ts';
import type { TrailDetailsData } from './details.ts';

export const DETAILS_FRESH_MS = 15 * 60_000;

interface DetailsState {
  data: TrailDetailsData | null;
  error: boolean;
  loading: boolean;
  checkedAt: number | null;
}

async function fetchDetails(id: string): Promise<TrailDetailsData> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(
      `/api/trail-details.php?id=${encodeURIComponent(id)}`,
      { signal: controller.signal },
    );
    if (!response.ok) throw new Error('Details unavailable');
    return parseTrailDetails(await response.json(), id);
  } finally {
    clearTimeout(timeout);
  }
}

export function createDetailsCache(request = fetchDetails, now = Date.now) {
  const entries = new Map<
    string,
    {
      state: DetailsState;
      freshUntil: number;
      pending: Promise<void> | null;
      listeners: Set<() => void>;
    }
  >();
  function entry(id: string) {
    let value = entries.get(id);
    if (!value) {
      value = {
        state: { data: null, error: false, loading: false, checkedAt: null },
        freshUntil: 0,
        pending: null,
        listeners: new Set(),
      };
      entries.set(id, value);
    }
    return value;
  }
  return {
    getSnapshot(id: string): DetailsState {
      return entry(id).state;
    },
    subscribe(id: string, listener: () => void) {
      const value = entry(id);
      value.listeners.add(listener);
      return () => {
        value.listeners.delete(listener);
      };
    },
    load(id: string, force = false): Promise<void> {
      const value = entry(id);
      if (value.pending) return value.pending;
      if (!force && !value.state.error && now() < value.freshUntil)
        return Promise.resolve();
      value.state = { ...value.state, loading: true };
      // Keep requests alive across unmounts so reopening shares the same work.
      value.pending = Promise.resolve()
        .then(() => request(id))
        .then((data) => {
          value.freshUntil = now() + DETAILS_FRESH_MS;
          value.state = {
            data,
            error: false,
            loading: false,
            checkedAt: now(),
          };
        })
        .catch(() => {
          value.state = {
            ...value.state,
            error: true,
            loading: false,
            checkedAt: now(),
          };
        })
        .finally(() => {
          value.pending = null;
          value.listeners.forEach((listener) => listener());
        });
      value.listeners.forEach((listener) => listener());
      return value.pending;
    },
  };
}

export const detailsCache = createDetailsCache();
