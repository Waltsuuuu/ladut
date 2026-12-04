import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addTrail,
  emptyPreferences,
  isTime,
  isTimeZone,
  updateSchedule,
  matchesSearch,
  morningTrailCount,
  parsePreferences,
  removeTrail,
  restoreTrail,
  updateNotifications,
} from './model.ts';

const knownIds = new Set(['1', '2']);

test('adding a trail is idempotent and preserves previous notification settings', () => {
  const first = updateNotifications(addTrail(emptyPreferences(), '1'), '1', {
    maintenance: false,
  });
  const second = addTrail(first, '2');
  assert.equal(addTrail(second, '1'), second);
  assert.equal(second.trails.length, 2);
  assert.equal(second.trails[0]?.notifications.maintenance, false);
  assert.equal(first.trails.length, 1);
});

test('pausing a trail removes it from the summary without changing its choices or other trails', () => {
  const initial = addTrail(addTrail(emptyPreferences(), '1'), '2');
  const paused = updateNotifications(initial, '1', { enabled: false });
  assert.equal(morningTrailCount(initial), 2);
  assert.equal(morningTrailCount(paused), 1);
  assert.equal(paused.trails[0]?.notifications.morning, true);
  assert.deepEqual(paused.trails[1], initial.trails[1]);
  const resumed = updateNotifications(paused, '1', { enabled: true });
  assert.deepEqual(resumed, initial);
});

test('morning participation is independent of maintenance and condition alerts', () => {
  const initial = addTrail(emptyPreferences(), '1');
  const changed = updateNotifications(initial, '1', { morning: false });
  assert.equal(morningTrailCount(changed), 0);
  assert.equal(changed.trails[0]?.notifications.maintenance, true);
  assert.equal(changed.trails[0]?.notifications.condition, true);
});

test('removal and undo preserve order, all notification choices, and morning time', () => {
  const initial = {
    ...updateNotifications(
      addTrail(addTrail(emptyPreferences(), '1'), '2'),
      '1',
      { condition: false },
    ),
    morningTime: '08:30',
  };
  const saved = initial.trails[0]!;
  const removed = removeTrail(initial, saved.trailId);
  assert.deepEqual(
    removed.trails.map((trail) => trail.trailId),
    ['2'],
  );
  assert.deepEqual(restoreTrail(removed, saved, 0), initial);
  assert.equal(restoreTrail(initial, saved, 0), initial);
});

test('saved preferences round-trip all independent settings', () => {
  const initial = {
    ...updateNotifications(addTrail(emptyPreferences(), '1'), '1', {
      enabled: false,
      morning: false,
      maintenance: false,
    }),
    morningTime: '09:15',
  };
  assert.deepEqual(
    parsePreferences(JSON.stringify(initial), knownIds),
    initial,
  );
});

test('untrusted storage rejects malformed JSON, shapes, booleans, versions and times', () => {
  const valid = addTrail(emptyPreferences(), '1');
  for (const raw of [
    '{',
    'null',
    '[]',
    '{}',
    JSON.stringify({ ...valid, version: 2 }),
    JSON.stringify({ ...valid, morningTime: '24:00' }),
    JSON.stringify({
      ...valid,
      trails: [{ trailId: '1', notifications: { enabled: 'false' } }],
    }),
  ]) {
    assert.throws(() => parsePreferences(raw, knownIds));
  }
});

test('storage ignores removed catalogue IDs and duplicate favourites', () => {
  const initial = addTrail(addTrail(emptyPreferences(), '1'), 'unknown');
  initial.trails.push(initial.trails[0]!);
  assert.deepEqual(
    parsePreferences(JSON.stringify(initial), knownIds).trails.map(
      (trail) => trail.trailId,
    ),
    ['1'],
  );
});

test('morning time accepts complete 24-hour times only', () => {
  for (const value of ['00:00', '07:00', '23:59'])
    assert.equal(isTime(value), true);
  for (const value of ['', '7:00', '12:60', '24:00', '07:00:00', null])
    assert.equal(isTime(value), false);
});

test('search tolerates accents, case, whitespace and combined city/name words', () => {
  const trail = {
    id: '1',
    name: 'Paloheinän 3 km latu',
    municipality: 'helsinki' as const,
  };
  assert.equal(matchesSearch(trail, '  PALOHEINA helsinki  '), true);
  assert.equal(matchesSearch(trail, ''), true);
  assert.equal(matchesSearch(trail, 'Vantaa'), false);
});

test('Espoo trails are searchable and restore alongside existing favourites', () => {
  const espoo = {
    id: '81088',
    name: 'Oittaan ensilumenlatu 750m',
    municipality: 'espoo' as const,
  };
  assert.equal(matchesSearch(espoo, 'espoo oittaa'), true);
  assert.equal(matchesSearch(espoo, 'vantaa'), false);
  const initial = addTrail(addTrail(emptyPreferences(), '1'), espoo.id);
  assert.deepEqual(
    parsePreferences(JSON.stringify(initial), new Set(['1', espoo.id])),
    initial,
  );
});

test('legacy preferences keep the default quiet hours and custom hours round-trip', () => {
  const legacy = { version: 1, morningTime: '06:15', trails: [] };
  assert.deepEqual(parsePreferences(JSON.stringify(legacy), knownIds), {
    ...legacy,
    timeZone: 'Europe/Helsinki',
    quietStart: '22:00',
    quietEnd: '07:00',
  });
  for (const [quietStart, quietEnd] of [
    ['21:15', '08:45'],
    ['12:00', '13:00'],
    ['00:00', '00:00'],
  ]) {
    const preferences = {
      ...addTrail(emptyPreferences(), '1'),
      quietStart: quietStart!,
      quietEnd: quietEnd!,
    };
    assert.deepEqual(
      parsePreferences(JSON.stringify(preferences), knownIds),
      preferences,
    );
  }
});
test('quiet-hour storage rejects malformed values instead of silently resetting them', () => {
  for (const field of ['quietStart', 'quietEnd']) {
    for (const invalid of ['24:00', '7:00', '12:60', '', null, 2200]) {
      assert.throws(() =>
        parsePreferences(
          JSON.stringify({ ...emptyPreferences(), [field]: invalid }),
          knownIds,
        ),
      );
    }
  }
});

test('schedule edits adopt the saving device timezone while retaining the other wall-clock settings', () => {
  const old = {
    ...emptyPreferences(),
    timeZone: 'Europe/Helsinki',
    morningTime: '07:00',
    quietStart: '22:00',
    quietEnd: '06:00',
  };
  const next = updateSchedule(
    old,
    { morningTime: '08:15' },
    'America/New_York',
  );
  assert.equal(next.timeZone, 'America/New_York');
  assert.equal(next.morningTime, '08:15');
  assert.equal(next.quietStart, '22:00');
  assert.equal(old.timeZone, 'Europe/Helsinki');
  assert.equal(updateSchedule(old, {}, 'Asia/Tokyo').morningTime, '07:00');
  assert.deepEqual(parsePreferences(JSON.stringify(next), knownIds), next);
});
test('named zones, UTC and non-hour offsets validate; malformed zones and numeric offsets do not', () => {
  for (const zone of [
    'Europe/Helsinki',
    'America/New_York',
    'Asia/Kathmandu',
    'Australia/Lord_Howe',
    'UTC',
  ])
    assert.equal(isTimeZone(zone), true);
  for (const zone of [
    '',
    'Mars/Olympus',
    '+02:00',
    'CET',
    'PST',
    '../Helsinki',
    null,
    2,
  ]) {
    assert.equal(isTimeZone(zone), false);
    assert.throws(() =>
      parsePreferences(
        JSON.stringify({ ...emptyPreferences(), timeZone: zone }),
        knownIds,
      ),
    );
  }
  assert.throws(() => updateSchedule(emptyPreferences(), {}, 'Mars/Olympus'));
});
