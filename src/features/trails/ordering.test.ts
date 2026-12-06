import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  addTrail,
  emptyPreferences,
  restoreTrail,
  removeTrail,
} from './model.ts';
import type { SavedTrail, Trail } from './model.ts';
import type { ConditionReport, TrailReport } from './reports.ts';
import {
  reorderTrails,
  dragTarget,
  currentLocation,
  defaultView,
  distanceKm,
  LOCATION_FRESH_MS,
  moveTrail,
  parseFavouriteView,
  parseTrailLocation,
  visibleFavourites,
} from './ordering.ts';
import type { FavouriteView, UserLocation } from './ordering.ts';

const now = Date.parse('2026-12-06T09:00:00Z');
const catalogue = new Map<string, Trail>([
  [
    '1',
    {
      id: '1',
      name: 'Helsinki',
      municipality: 'helsinki',
      location: [60.2, 24.9],
    },
  ],
  [
    '2',
    { id: '2', name: 'Espoo', municipality: 'espoo', location: [60.2, 24.6] },
  ],
  ['3', { id: '3', name: 'Vantaa', municipality: 'vantaa', location: null }],
  [
    '4',
    {
      id: '4',
      name: 'Same point',
      municipality: 'helsinki',
      location: [60.2, 24.9],
    },
  ],
]);
const saved = ['3', '2', '1', '4'].map((id) => ({
  trailId: id,
  notifications: {
    enabled: id !== '3',
    morning: true,
    maintenance: false,
    condition: true,
  },
}));
const ids = (trails: SavedTrail[]) => trails.map((t) => t.trailId);
const location: UserLocation = {
  point: [60.2, 24.9],
  accuracy: 50,
  timestamp: now,
};
const view = (
  order: FavouriteView['order'],
  city: FavouriteView['city'] = 'all',
) => ({ order, city });
const report = (
  quality: ConditionReport['quality'],
  minutes: number,
  value = 'maintenance_finished',
): ConditionReport => ({
  label: quality,
  quality,
  value,
  reportedAt: new Date(now - minutes * 60_000).toISOString(),
  expiresAt: null,
});
function reports(values: [string, Partial<TrailReport>][]) {
  return new Map(
    values.map(([id, value]) => [
      id,
      { id, condition: null, maintenance: null, notice: null, ...value },
    ]),
  );
}

test('view preferences round-trip while invalid, corrupt and inherited option names reset safely', () => {
  assert.deepEqual(
    parseFavouriteView(JSON.stringify(view('nearest', 'espoo'))),
    view('nearest', 'espoo'),
  );
  for (const raw of [
    null,
    '{',
    'null',
    '[]',
    JSON.stringify({ order: '__proto__', city: 'all' }),
    JSON.stringify({ order: 'constructor', city: 'all' }),
    JSON.stringify({ order: 'manual', city: 'turku' }),
    JSON.stringify({ order: 'manual' }),
  ]) {
    assert.deepEqual(parseFavouriteView(raw), defaultView);
  }
});

test('coordinate mapping rejects swapped and missing points; distances are approximate great-circle distances', () => {
  assert.deepEqual(parseTrailLocation([60.2, 24.9]), [60.2, 24.9]);
  for (const point of [
    null,
    undefined,
    [24.9, 60.2],
    [NaN, 24],
    [60, Infinity],
    [60],
    [60, 24, 1],
    ['60', 24],
  ])
    assert.equal(parseTrailLocation(point), null);
  assert.equal(distanceKm([60, 24], [60, 24]), 0);
  assert.ok(Math.abs(distanceKm([60, 24], [61, 24]) - 111.195) < 0.01);
  assert.ok(distanceKm([0, 179.9], [0, -179.9]) < 23);
});

test('bundled coordinates cover exactly the existing catalogue IDs and remain valid public Finnish points', () => {
  const catalogue = JSON.parse(
    readFileSync(new URL('./data/catalogue.json', import.meta.url), 'utf8'),
  );
  const data = JSON.parse(
    readFileSync(new URL('./data/locations.json', import.meta.url), 'utf8'),
  );
  assert.deepEqual(
    Object.keys(data.locations).sort(),
    catalogue.trails.map((t: Trail) => t.id).sort(),
  );
  assert.ok(
    Object.values(data.locations).every(
      (p) => p === null || parseTrailLocation(p) !== null,
    ),
  );
  assert.equal(data.source, catalogue.source);
});

test('manual moves retain every notification choice and boundaries are safe', () => {
  const preferences = { ...emptyPreferences(), trails: saved };
  const moved = moveTrail(preferences, '1', -1);
  assert.deepEqual(ids(moved.trails), ['3', '1', '2', '4']);
  assert.deepEqual(ids(preferences.trails), ['3', '2', '1', '4']);
  assert.equal(moved.trails[1], preferences.trails[2]);
  assert.equal(moveTrail(preferences, '3', -1), preferences);
  assert.equal(moveTrail(preferences, '4', 1), preferences);
  assert.equal(moveTrail(preferences, 'missing', 1), preferences);
});

test('nearest sort keeps equal-distance manual order and missing trail points last without mutating favourites', () => {
  const before = structuredClone(saved);
  const visible = visibleFavourites(
    saved,
    catalogue,
    new Map(),
    view('nearest'),
    location,
    now,
  );
  assert.deepEqual(ids(visible), ['1', '4', '2', '3']);
  assert.deepEqual(saved, before);
  assert.equal(visible[0], saved[2]);
  assert.deepEqual(
    ids(
      visibleFavourites(
        saved,
        catalogue,
        new Map(),
        view('manual'),
        location,
        now,
      ),
    ),
    ids(saved),
  );
});

test('missing, old or invalid-time user positions fall back to manual order; city filtering still works', () => {
  for (const position of [
    null,
    { ...location, timestamp: now - LOCATION_FRESH_MS },
    { ...location, timestamp: now + 300_001 },
  ]) {
    assert.equal(currentLocation(position, now), null);
    assert.deepEqual(
      ids(
        visibleFavourites(
          saved,
          catalogue,
          new Map(),
          view('nearest'),
          position,
          now,
        ),
      ),
      ids(saved),
    );
  }
  assert.deepEqual(
    ids(
      visibleFavourites(
        saved,
        catalogue,
        new Map(),
        view('nearest', 'espoo'),
        null,
        now,
      ),
    ),
    ['2'],
  );
});

test('grooming sort ranks only recent completed grooming, with old/future/unknown records last', () => {
  const data = reports([
    ['1', { maintenance: report('unknown', 10) }],
    ['2', { maintenance: report('unknown', 20) }],
    ['3', { maintenance: report('unknown', -30) }],
    ['4', { maintenance: report('unknown', 1, 'maintenance_started') }],
  ]);
  assert.deepEqual(
    ids(visibleFavourites(saved, catalogue, data, view('groomed'), null, now)),
    ['1', '2', '3', '4'],
  );
  data.set('1', {
    id: '1',
    condition: null,
    maintenance: report('unknown', 49 * 60),
    notice: null,
  });
  assert.deepEqual(
    ids(visibleFavourites(saved, catalogue, data, view('groomed'), null, now)),
    ['2', '3', '1', '4'],
  );
});

test('condition sort never promotes old, expired or future good reports over current reports', () => {
  const data = reports([
    ['1', { condition: report('good', 49 * 60) }],
    ['2', { condition: report('satisfactory', 10) }],
    ['3', { condition: report('unusable', 10) }],
    ['4', { condition: report('good', 10) }],
  ]);
  assert.deepEqual(
    ids(
      visibleFavourites(saved, catalogue, data, view('condition'), null, now),
    ),
    ['4', '2', '3', '1'],
  );
  data.get('4')!.condition = {
    ...report('good', 10),
    expiresAt: new Date(now).toISOString(),
  };
  data.get('1')!.condition = report('good', -30);
  assert.deepEqual(
    ids(
      visibleFavourites(saved, catalogue, data, view('condition'), null, now),
    ),
    ['2', '3', '1', '4'],
  );
  assert.deepEqual(
    ids(
      visibleFavourites(
        saved,
        catalogue,
        data,
        view('condition'),
        null,
        now,
        true,
      ),
    ),
    ids(saved),
  );
  assert.deepEqual(
    ids(
      visibleFavourites(
        saved,
        catalogue,
        data,
        view('groomed'),
        null,
        now,
        true,
      ),
    ),
    ids(saved),
  );
});

test('filtering changes only the view; clearing it restores the manual order and undo uses the original index', () => {
  const preferences = { ...addTrail(emptyPreferences(), '1'), trails: saved };
  const filtered = visibleFavourites(
    saved,
    catalogue,
    new Map(),
    view('nearest', 'helsinki'),
    location,
    now,
  );
  assert.deepEqual(ids(filtered), ['1', '4']);
  const removed = filtered[0];
  const originalIndex = saved.findIndex((t) => t.trailId === removed.trailId);
  const restored = restoreTrail(
    removeTrail(preferences, removed.trailId),
    removed,
    originalIndex,
  );
  assert.deepEqual(restored, preferences);
  assert.deepEqual(
    visibleFavourites(
      saved.filter((t) => t.trailId === '1'),
      catalogue,
      new Map(),
      view('manual', 'espoo'),
      null,
      now,
    ),
    [],
  );
  assert.deepEqual(
    ids(visibleFavourites(saved, catalogue, new Map(), defaultView, null, now)),
    ids(saved),
  );
  assert.deepEqual(
    ids(
      visibleFavourites(
        saved,
        catalogue,
        new Map(),
        view('manual', 'vantaa'),
        null,
        now,
      ),
    ),
    ['3'],
  );
});

test('drag reorder moves across several rows, preserves choices and safely rejects invalid drops', () => {
  const moved = reorderTrails(saved, '3', 3);
  assert.deepEqual(ids(moved), ['2', '1', '4', '3']);
  assert.equal(moved[3], saved[0]);
  assert.deepEqual(ids(saved), ['3', '2', '1', '4']);
  assert.deepEqual(ids(reorderTrails(moved, '3', 0)), ids(saved));
  for (const target of [-1, 4, NaN, 1.5])
    assert.equal(reorderTrails(saved, '3', target), saved);
  assert.equal(reorderTrails(saved, '3', 0), saved);
  assert.equal(reorderTrails(saved, 'missing', 1), saved);
});

test('drag targets use row centres and scroll offset, clamping at the list ends', () => {
  const centers = [20, 80, 170, 250];
  assert.equal(dragTarget(centers, -100), 0);
  assert.equal(dragTarget(centers, 100), 1);
  assert.equal(dragTarget(centers, 180), 2);
  assert.equal(dragTarget(centers, 100 + 150), 3);
  assert.equal(dragTarget(centers, 1000), 3);
  assert.equal(dragTarget([], 20), -1);
  assert.equal(dragTarget(centers, NaN), -1);
});
