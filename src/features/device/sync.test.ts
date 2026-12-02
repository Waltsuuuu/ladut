import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { keepLocalDraft, parseSyncDraft } from './sync.ts';

const id = 'a'.repeat(32);
test('pending local edits survive reconnect only for the same signed-in device', () => {
  assert.equal(
    keepLocalDraft({ deviceId: id, pending: true }, id, false),
    true,
  );
  assert.equal(
    keepLocalDraft({ deviceId: 'b'.repeat(32), pending: true }, id, false),
    false,
  );
  assert.equal(
    keepLocalDraft({ deviceId: id, pending: false }, id, true),
    true,
  );
  assert.equal(keepLocalDraft(null, id, false), false);
  assert.equal(keepLocalDraft(null, id, true), false);
  assert.equal(
    keepLocalDraft({ deviceId: 'b'.repeat(32), pending: true }, id, true),
    false,
  );
});
test('corrupt sync metadata is ignored without exposing any authentication material', () => {
  for (const raw of [
    '{',
    'null',
    '{}',
    JSON.stringify({ deviceId: id, pending: 'true' }),
  ])
    assert.equal(parseSyncDraft(raw), null);
  assert.deepEqual(
    parseSyncDraft(
      JSON.stringify({ deviceId: id, pending: true, token: 'ignored' }),
    ),
    { deviceId: id, pending: true },
  );
});
test('push worker displays malformed payloads and opens only its own application', async () => {
  const handlers: Record<string, (event: unknown) => void> = {};
  const shown: unknown[] = [];
  const opened: string[] = [];
  const self = {
    location: { origin: 'https://ladut.wheino.com' },
    addEventListener: (name: string, handler: (event: unknown) => void) => {
      handlers[name] = handler;
    },
    skipWaiting: () => {},
    registration: {
      showNotification: async (...args: unknown[]) => {
        shown.push(args);
      },
    },
    clients: {
      claim: async () => {},
      matchAll: async () => [],
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
  };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, URL });
  let pending: Promise<unknown> = Promise.resolve();
  handlers.push!({
    data: {
      json: () => {
        throw new Error('Malformed JSON');
      },
    },
    waitUntil: (value: Promise<unknown>) => {
      pending = value;
    },
  });
  await pending;
  assert.equal(shown.length, 1);
  handlers.notificationclick!({
    notification: { close: () => {}, data: { url: 'https://evil.example' } },
    waitUntil: (value: Promise<unknown>) => {
      pending = value;
    },
  });
  await pending;
  assert.deepEqual(opened, ['https://ladut.wheino.com/']);
});
