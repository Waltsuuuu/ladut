import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDetailsCache, DETAILS_FRESH_MS } from './detailsCache.ts';
import { forecastSlots, weatherIsOld } from './details.ts';
import type { TrailDetailsData } from './details.ts';

const start = Date.parse('2026-12-06T08:00:00Z');
function details(id: string): TrailDetailsData {
  const point = {
    time: new Date(start).toISOString(),
    temperature: -4,
    code: 71,
    isDay: true,
  };
  return {
    id,
    info: null,
    weather: {
      fetchedAt: point.time,
      isFallback: false,
      data: {
        current: point,
        hours: Array.from({ length: 24 }, (_, i) => ({
          ...point,
          time: new Date(start + i * 3_600_000).toISOString(),
        })),
      },
    },
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

test('reopening and foreground checks reuse fresh data without loading or requests', async () => {
  let now = start;
  let requests = 0;
  const cache = createDetailsCache(
    async (id) => {
      requests++;
      return details(id);
    },
    () => now,
  );
  await cache.load('1');
  const saved = cache.getSnapshot('1');
  now += DETAILS_FRESH_MS - 1;
  await cache.load('1');
  await cache.load('1');
  assert.equal(requests, 1);
  assert.equal(cache.getSnapshot('1'), saved);
  assert.equal(saved.loading, false);
});

test('close/reopen and simultaneous consumers share work even with no subscribers', async () => {
  const response = deferred<TrailDetailsData>();
  let requests = 0;
  const cache = createDetailsCache(() => {
    requests++;
    return response.promise;
  });
  let notifications = 0;
  const unsubscribe = cache.subscribe('1', () => notifications++);
  const first = cache.load('1');
  unsubscribe();
  assert.equal(cache.load('1'), first);
  await Promise.resolve();
  assert.equal(requests, 1);
  assert.equal(cache.getSnapshot('1').loading, true);
  response.resolve(details('1'));
  await first;
  assert.equal(notifications, 1);
  assert.equal(cache.getSnapshot('1').data?.id, '1');
  assert.equal(cache.getSnapshot('1').loading, false);
});

test('expiry refreshes in the background and trail IDs stay isolated', async () => {
  let now = start;
  const response = deferred<TrailDetailsData>();
  let requests = 0;
  const cache = createDetailsCache(
    async (id) => {
      requests++;
      return requests <= 2 ? details(id) : response.promise;
    },
    () => now,
  );
  await cache.load('1');
  await cache.load('2');
  const first = cache.getSnapshot('1').data;
  const second = cache.getSnapshot('2');
  now += DETAILS_FRESH_MS;
  const refresh = cache.load('1');
  assert.equal(cache.getSnapshot('1').data, first);
  assert.equal(cache.getSnapshot('1').loading, true);
  assert.equal(cache.getSnapshot('2'), second);
  const replacement = details('1');
  response.resolve(replacement);
  await refresh;
  assert.equal(requests, 3);
  assert.equal(cache.getSnapshot('1').data, replacement);
});

test('failed refresh retains timestamps and usable data; retry bypasses freshness', async () => {
  let now = start;
  let fail = false;
  let requests = 0;
  const cache = createDetailsCache(
    async (id) => {
      requests++;
      if (fail) throw new Error('offline');
      return details(id);
    },
    () => now,
  );
  await cache.load('1');
  const original = cache.getSnapshot('1').data;
  fail = true;
  await cache.load('1', true);
  assert.equal(cache.getSnapshot('1').data, original);
  assert.equal(cache.getSnapshot('1').error, true);
  assert.equal(cache.getSnapshot('1').loading, false);
  fail = false;
  await cache.load('1');
  assert.equal(requests, 3);
  assert.equal(cache.getSnapshot('1').error, false);
  now += 3_600_001;
  const weather = cache.getSnapshot('1').data!.weather!;
  assert.equal(weather.fetchedAt, new Date(start).toISOString());
  assert.equal(weatherIsOld(weather, now), true);
  assert.ok(
    forecastSlots(weather.data.hours, now).every(
      (p) => Date.parse(p.time) > now,
    ),
  );
});

test('initial failures do not cache success or prevent a later retry', async () => {
  let fail = true;
  const cache = createDetailsCache(async (id) => {
    if (fail) throw new Error('offline');
    return details(id);
  });
  await cache.load('1');
  assert.equal(cache.getSnapshot('1').data, null);
  assert.equal(cache.getSnapshot('1').error, true);
  fail = false;
  await cache.load('1', true);
  assert.equal(cache.getSnapshot('1').data?.id, '1');
  assert.equal(cache.getSnapshot('1').error, false);
});
