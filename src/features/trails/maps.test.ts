import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchTrailMap, parseMapLocation, parseRouteLines } from './maps.ts';

const unit = {
  id: 60871,
  location: { type: 'Point', coordinates: [25.124372, 60.27857] },
  identifiers: [{ namespace: 'lipas', value: '601765' }],
};
const route = {
  'lipas-id': 601765,
  status: 'active',
  location: {
    geometries: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [25.12, 60.27, 17],
              [25.13, 60.28, 18],
            ],
          },
        },
      ],
    },
  },
};

test('map locations preserve the exact city-to-LIPAS identifier link and swap coordinate order', () => {
  assert.deepEqual(parseMapLocation(unit, '60871'), {
    location: [60.27857, 25.124372],
    lipasId: 601765,
  });
  assert.equal(
    parseMapLocation({ ...unit, identifiers: [] }, '60871').lipasId,
    null,
  );
  assert.equal(
    parseMapLocation(
      { ...unit, identifiers: [{ namespace: 'lipas', value: '../elsewhere' }] },
      '60871',
    ).lipasId,
    null,
  );
  assert.throws(() => parseMapLocation(unit, '57401'));
  assert.throws(() =>
    parseMapLocation(
      { ...unit, location: { type: 'Point', coordinates: [NaN, 60] } },
      '60871',
    ),
  );
});

test('route mapping keeps real line segments separate and ignores altitude and non-route geometry', () => {
  assert.deepEqual(parseRouteLines(route, 601765), [
    [
      [60.27, 25.12],
      [60.28, 25.13],
    ],
  ]);
  const multi = structuredClone(route);
  Object.assign(multi.location.geometries.features[0]!.geometry, {
    type: 'MultiLineString',
    coordinates: [
      [
        [25.1, 60.1],
        [25.2, 60.2],
      ],
      [
        [25.3, 60.3],
        [25.4, 60.4],
      ],
    ],
  });
  assert.deepEqual(parseRouteLines(multi, 601765), [
    [
      [60.1, 25.1],
      [60.2, 25.2],
    ],
    [
      [60.3, 25.3],
      [60.4, 25.4],
    ],
  ]);
  assert.deepEqual(
    parseRouteLines({ ...route, status: 'out-of-service-permanently' }, 601765),
    [],
  );
  const point = structuredClone(route);
  Object.assign(point.location.geometries.features[0]!.geometry, {
    type: 'Point',
    coordinates: [25.1, 60.1],
  });
  assert.deepEqual(parseRouteLines(point, 601765), []);
});

test('wrong IDs, invalid coordinates and excessive geometry are rejected rather than drawing a false trail', () => {
  assert.throws(() => parseRouteLines(route, 42));
  const bad = structuredClone(route);
  bad.location.geometries.features[0]!.geometry.coordinates = [
    [200, 60],
    [25, 60],
  ];
  assert.throws(() => parseRouteLines(bad, 601765));
  bad.location.geometries.features[0]!.geometry.coordinates = Array.from(
    { length: 50_001 },
    () => [25, 60],
  );
  assert.throws(() => parseRouteLines(bad, 601765));
});

test('a LIPAS outage preserves the city location and never substitutes an invented route', async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    urls.push(url);
    assert.equal(init?.credentials, 'omit');
    if (url.includes('api.hel.fi'))
      return new Response(JSON.stringify({ ...unit, id: 1 }), { status: 200 });
    throw new Error('Temporary outage');
  };
  try {
    const result = await fetchTrailMap('1', new AbortController().signal);
    assert.deepEqual(result.location, [60.27857, 25.124372]);
    assert.deepEqual(result.lines, []);
    assert.equal(result.routeUnavailable, true);
    assert.equal(urls[1], 'https://api.lipas.fi/v2/sports-sites/601765');
  } finally {
    globalThis.fetch = original;
  }
});

test('successful public map data is reused, and trails without a linked route only request their location', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ ...unit, id: 2, identifiers: [] }), {
      status: 200,
    });
  };
  try {
    const signal = new AbortController().signal;
    const first = await fetchTrailMap('2', signal);
    const second = await fetchTrailMap('2', signal);
    assert.deepEqual(first.lines, []);
    assert.equal(first.routeUnavailable, false);
    assert.deepEqual(first, second);
    assert.equal(calls, 1);
    await assert.rejects(fetchTrailMap('../bad', signal));
  } finally {
    globalThis.fetch = original;
  }
});

test('route timeout still returns the city location already received', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  globalThis.fetch = async (input) => {
    if (String(input).includes('api.hel.fi'))
      return new Response(JSON.stringify({ ...unit, id: 3 }), { status: 200 });
    controller.abort();
    throw new DOMException('Timed out', 'AbortError');
  };
  try {
    const result = await fetchTrailMap('3', controller.signal);
    assert.deepEqual(result.location, [60.27857, 25.124372]);
    assert.deepEqual(result.lines, []);
    assert.equal(result.routeUnavailable, true);
  } finally {
    globalThis.fetch = original;
  }
});
