import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMorningSummary } from './model.ts';

const summary = {
  date: '2026-12-03',
  createdAt: '2026-12-03T05:00:00Z',
  isFallback: true,
  unavailable: false,
  rows: [
    {
      trailId: '54009',
      name: 'Paloheinä',
      condition: 'Suljettu (vanha tieto)',
      detail: 'Raportti 9.3.2026 12:42',
    },
  ],
};

test('morning receipt preserves source labels and historical IDs, including removed trails', () => {
  assert.deepEqual(parseMorningSummary(summary), summary);
  assert.equal(parseMorningSummary(null), null);
  assert.equal(
    parseMorningSummary({
      ...summary,
      rows: [{ ...summary.rows[0], trailId: '999999999' }],
    })?.rows.length,
    1,
  );
});

test('morning receipt rejects corrupt flags, dates, duplicate IDs and oversized details', () => {
  for (const value of [
    {},
    { ...summary, createdAt: 'not-a-date' },
    { ...summary, isFallback: 'true' },
    { ...summary, rows: [summary.rows[0], summary.rows[0]] },
    { ...summary, rows: [{ ...summary.rows[0], detail: 'x'.repeat(1501) }] },
  ])
    assert.throws(() => parseMorningSummary(value));
});
