import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseReports,
  reportAge,
  formatReportTime,
  formatReportAge,
} from './reports.ts';

const report = {
  reportedAt: '2026-12-03T06:00:00+00:00',
  expiresAt: null,
  label: 'Hyvä',
  value: 'good',
  quality: 'good',
};
const now = Date.parse('2026-12-03T07:00:00Z');
const snapshot = {
  fetchedAt: '2026-12-03T06:50:00Z',
  servedAt: '2026-12-03T06:55:00Z',
  isFallback: false,
  reports: [
    { id: '54009', condition: report, maintenance: null, notice: null },
  ],
};

test('API parsing keeps report dates distinct from fetch and serve dates', () => {
  const parsed = parseReports(snapshot);
  assert.equal(parsed.reports[0]?.condition?.reportedAt, report.reportedAt);
  assert.notEqual(parsed.fetchedAt, parsed.reports[0]?.condition?.reportedAt);
  assert.equal(parsed.reports[0]?.maintenance, null);
});
test('API rejects malformed envelopes, timestamps, quality, missing fields and duplicate IDs', () => {
  for (const value of [
    null,
    {},
    { ...snapshot, isFallback: 'false' },
    { ...snapshot, fetchedAt: 'yesterday' },
    { ...snapshot, reports: [...snapshot.reports, ...snapshot.reports] },
    { ...snapshot, reports: [{ id: '1' }] },
    {
      ...snapshot,
      reports: [
        {
          ...snapshot.reports[0],
          condition: { ...report, quality: 'perfect' },
        },
      ],
    },
  ]) {
    assert.throws(() => parseReports(value));
  }
});
test('old, expired and future reports cannot receive a current-condition treatment', () => {
  assert.equal(reportAge(report, now), 'current');
  assert.equal(reportAge(report, Date.parse('2026-12-05T06:00:01Z')), 'old');
  assert.equal(
    reportAge({ ...report, expiresAt: '2026-12-03T06:30:00Z' }, now),
    'old',
  );
  assert.equal(
    reportAge({ ...report, reportedAt: '2026-12-04T06:00:00Z' }, now),
    'future',
  );
});
test('a successful fetch cannot make a report from last season current', () => {
  const parsed = parseReports({
    ...snapshot,
    reports: [
      {
        ...snapshot.reports[0],
        condition: { ...report, reportedAt: '2026-03-09T10:42:11Z' },
      },
    ],
  });
  assert.equal(reportAge(parsed.reports[0]!.condition!, now), 'old');
});
test('display uses Helsinki time through winter and summer offsets', () => {
  assert.match(formatReportTime('2026-12-03T06:00:00Z'), /08[.:]00/);
  assert.match(formatReportTime('2026-07-03T06:00:00Z'), /09[.:]00/);
});

test('visible report age uses source time with elapsed-hour and day boundaries', () => {
  assert.equal(formatReportAge('2026-12-03T06:30:00Z', now), 'Alle 1 h vanha');
  assert.equal(formatReportAge(report.reportedAt, now), '1 h vanha');
  assert.equal(formatReportAge('2026-12-02T07:01:00Z', now), '23 h vanha');
  assert.equal(formatReportAge('2026-12-02T07:00:00Z', now), '1 vrk vanha');
  assert.equal(formatReportAge('2026-11-21T07:00:00Z', now), '12 vrk vanha');
  assert.equal(
    formatReportAge('2026-12-04T07:00:00Z', now),
    'Ajankohta tulevaisuudessa',
  );
});
