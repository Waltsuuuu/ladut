import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  parseTrailDetails,
  forecastSlots,
  weatherHour,
  weatherSymbol,
  temperatureLabel,
  lightingLabel,
  trailFacts,
  skiStyles,
  weatherIsOld,
} from './details.ts';
import type { TrailInfo, WeatherPoint } from './details.ts';

const raw = JSON.parse(
  readFileSync(
    new URL(
      '../../../server/tests/fixtures/trail-weather.json',
      import.meta.url,
    ),
    'utf8',
  ),
);
const point = (index: number): WeatherPoint => ({
  time: new Date(raw.hourly.time[index] * 1000).toISOString(),
  temperature: raw.hourly.temperature_2m[index],
  code: raw.hourly.weather_code[index],
  isDay: Boolean(raw.hourly.is_day[index]),
});
const info: TrailInfo = {
  classic: true,
  skating: true,
  lengthKm: 3,
  litLengthKm: 3,
  sourceUpdatedAt: null,
  lipasId: 527319,
};
const weather = {
  fetchedAt: '2026-12-04T20:00:00Z',
  isFallback: false,
  data: {
    current: { ...point(0), time: '2026-12-04T20:00:00Z' },
    hours: raw.hourly.time.map((_: unknown, i: number) => point(i)),
  },
};
const response = {
  id: '54009',
  info: { fetchedAt: weather.fetchedAt, isFallback: false, data: info },
  weather,
};

test('detail parser validates real mapped source data and keeps independent timestamps', () => {
  const parsed = parseTrailDetails(response, '54009');
  assert.equal(parsed.info?.data.lengthKm, 3);
  assert.equal(parsed.weather?.data.hours.length, raw.hourly.time.length);
  assert.equal(parsed.weather?.data.current.time, weather.data.current.time);
  assert.deepEqual(
    parseTrailDetails({ id: '1', info: null, weather: null }, '1'),
    { id: '1', info: null, weather: null },
  );
});
test('wrong IDs, missing booleans, Fahrenheit temperatures and unordered hours are rejected', () => {
  for (const value of [
    { ...response, id: '5' },
    {
      ...response,
      info: { ...response.info, data: { ...info, classic: 'true' } },
    },
    {
      ...response,
      info: { ...response.info, data: { ...info, lengthKm: -1 } },
    },
    {
      ...response,
      info: { ...response.info, data: { ...info, litLengthKm: 4 } },
    },
    {
      ...response,
      weather: {
        ...weather,
        data: {
          ...weather.data,
          current: { ...weather.data.current, temperature: 120 },
        },
      },
    },
    {
      ...response,
      weather: {
        ...weather,
        data: { ...weather.data, hours: [...weather.data.hours].reverse() },
      },
    },
    { ...response, weather: { ...weather, fetchedAt: 'yesterday' } },
  ])
    assert.throws(() => parseTrailDetails(value, '54009'));
});
function hoursFrom(start: string, count = 36): WeatherPoint[] {
  return Array.from({ length: count }, (_, index) => ({
    time: new Date(Date.parse(start) + index * 3_600_000).toISOString(),
    temperature: -4,
    code: 71,
    isDay: false,
  }));
}
test('two-hour slots skip past hours and continue through Helsinki midnight', () => {
  const hours = hoursFrom('2026-12-04T18:00:00Z');
  const selected = forecastSlots(hours, Date.parse('2026-12-04T19:30:00Z'));
  assert.deepEqual(
    selected.map((point) => weatherHour(point.time)),
    ['22', '00', '02', '04'],
  );
  assert.deepEqual(
    selected.map((point) => point.time),
    [hours[2].time, hours[4].time, hours[6].time, hours[8].time],
  );
  assert.deepEqual(
    forecastSlots(hours, Date.parse('2026-12-10T00:00:00Z')),
    [],
  );
});
test('DST transitions retain distinct instants and exactly two elapsed hours between slots', () => {
  for (const date of ['2026-03-28T22:30:00Z', '2026-10-24T21:30:00Z']) {
    const selected = forecastSlots(
      hoursFrom(date.replace('30:00', '00:00')),
      Date.parse(date),
    );
    assert.equal(selected.length, 4);
    for (let i = 1; i < selected.length; i++)
      assert.equal(
        Date.parse(selected[i].time) - Date.parse(selected[i - 1].time),
        7_200_000,
      );
  }
  assert.equal(weatherHour('2026-10-25T00:00:00Z'), '03');
  assert.equal(weatherHour('2026-10-25T01:00:00Z'), '03');
});
test('weather icons distinguish day/night, snow, freezing rain and unknown codes', () => {
  assert.equal(weatherSymbol(0, false).icon, 'moon');
  assert.equal(weatherSymbol(0, true).icon, 'sun');
  assert.equal(weatherSymbol(73, true).icon, 'snow');
  assert.equal(weatherSymbol(66, true).icon, 'freezing-rain');
  assert.equal(weatherSymbol(61, true).icon, 'rain');
  assert.equal(weatherSymbol(97, true).icon, 'storm');
  assert.equal(weatherSymbol(null, true).icon, 'unknown');
  assert.equal(weatherSymbol(9, true).icon, 'unknown');
  assert.equal(temperatureLabel(-0.2), '0°');
  assert.equal(temperatureLabel(-4.3), '−4°');
  assert.equal(temperatureLabel(null), '–');
});
test('missing values do not become false, an unlit route or a fabricated ski style', () => {
  assert.equal(lightingLabel(info), 'Valaistu');
  assert.equal(lightingLabel({ ...info, litLengthKm: 0 }), 'Ei valaistusta');
  assert.equal(
    lightingLabel({ ...info, litLengthKm: 1.5 }),
    'Valaistu 1,5 km / 3 km',
  );
  assert.equal(lightingLabel({ ...info, litLengthKm: null }), null);
  assert.equal(skiStyles(info), 'Perinteinen · Vapaa');
  assert.equal(skiStyles({ ...info, classic: null, skating: null }), null);
  assert.equal(skiStyles({ ...info, classic: false, skating: true }), 'Vapaa');
});
test('a successful fetch cannot make an old current-weather model time fresh', () => {
  const now = Date.parse('2026-12-04T20:10:00Z');
  assert.equal(weatherIsOld(weather, now), false);
  assert.equal(weatherIsOld({ ...weather, isFallback: true }, now), true);
  assert.equal(weatherIsOld(weather, now + 3_600_000), true);
  assert.equal(
    weatherIsOld(
      {
        ...weather,
        data: {
          ...weather.data,
          current: { ...weather.data.current, time: '2026-12-04T18:00:00Z' },
        },
      },
      now,
    ),
    true,
  );
});

test('expanded facts omit unknown values while preserving explicitly unlit routes', () => {
  assert.deepEqual(trailFacts(null), []);
  assert.deepEqual(
    trailFacts({
      ...info,
      classic: null,
      skating: null,
      lengthKm: null,
      litLengthKm: null,
    }),
    [],
  );
  assert.deepEqual(
    trailFacts({
      ...info,
      classic: null,
      skating: null,
      lengthKm: null,
      litLengthKm: 0,
    }),
    [{ icon: 'light', label: 'Ei valaistusta' }],
  );
  assert.deepEqual(
    trailFacts({ ...info, litLengthKm: null }).map((fact) => fact.icon),
    ['ski', 'length'],
  );
});
