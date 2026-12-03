import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { notificationsEnabled } from './push.ts';

function environment(
  t: TestContext,
  options: {
    permission?: NotificationPermission;
    subscribed?: boolean;
    registration?: boolean;
    supported?: boolean;
    iphone?: boolean;
    standalone?: boolean;
    fail?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const notification = { permission: options.permission ?? 'granted' };
  const globals = {
    Notification: notification,
    navigator: {
      userAgent: options.iphone ? 'iPhone' : 'Browser',
      serviceWorker: {
        getRegistration: async (scope: string) => {
          calls.push(scope);
          if (options.fail) throw new Error('Subscription lookup unavailable');
          if (options.registration === false) return undefined;
          return {
            pushManager: {
              getSubscription: async () =>
                options.subscribed === false ? null : { endpoint: 'example' },
            },
          };
        },
      },
    },
    window: {
      matchMedia: () => ({ matches: options.standalone ?? false }),
      Notification: notification,
      ...(options.supported === false ? {} : { PushManager: {} }),
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  return calls;
}

test('notifications are enabled only with server consent, browser permission and a local subscription', async (t) => {
  const calls = environment(t);
  assert.equal(await notificationsEnabled(true), true);
  assert.deepEqual(calls, ['/']);
});

test('a local subscription cannot override notifications disabled on the server', async (t) => {
  const calls = environment(t);
  assert.equal(await notificationsEnabled(false), false);
  assert.deepEqual(calls, []);
});

for (const permission of ['default', 'denied'] as const) {
  test(`server subscription with ${permission} permission is still disabled`, async (t) => {
    const calls = environment(t, { permission });
    assert.equal(await notificationsEnabled(true), false);
    assert.deepEqual(calls, []);
  });
}

for (const options of [{ subscribed: false }, { registration: false }]) {
  test(`missing local push state is disabled: ${JSON.stringify(options)}`, async (t) => {
    environment(t, options);
    assert.equal(await notificationsEnabled(true), false);
  });
}

test('iPhone Safari requires home-screen installation before notifications are enabled', async (t) => {
  const calls = environment(t, { iphone: true });
  assert.equal(await notificationsEnabled(true), false);
  assert.deepEqual(calls, []);
});

test('installed iPhone apps can use their existing notification subscription', async (t) => {
  environment(t, { iphone: true, standalone: true });
  assert.equal(await notificationsEnabled(true), true);
});

test('unsupported browsers do not attempt a subscription lookup', async (t) => {
  const calls = environment(t, { supported: false });
  assert.equal(await notificationsEnabled(true), false);
  assert.deepEqual(calls, []);
});

test('a subscription lookup failure stays unknown instead of being reported as disabled', async (t) => {
  environment(t, { fail: true });
  await assert.rejects(() => notificationsEnabled(true));
});
