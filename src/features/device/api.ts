import { knownTrailIds } from '../trails/catalogue';
import { parsePreferences } from '../trails/model';
import type { Preferences } from '../trails/model';

export type DeviceStatus =
  | { ready: false; paired: false }
  | { ready: true; paired: false }
  | {
      ready: true;
      paired: true;
      deviceId: string;
      preferences: Preferences;
      publicKey: string;
      subscribed: boolean;
    };

export async function deviceRequest(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`/api/${path}.php`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method !== 'GET' ? { body: JSON.stringify(body ?? {}) } : {}),
      signal: controller.signal,
    });
    const data: unknown = await response.json();
    if (!response.ok) {
      const message =
        data &&
        typeof data === 'object' &&
        'error' in data &&
        typeof data.error === 'string'
          ? data.error
          : 'Laitepalvelun pyyntö epäonnistui.';
      throw new Error(message);
    }
    return data;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function parseDeviceStatus(value: unknown): DeviceStatus {
  if (
    !value ||
    typeof value !== 'object' ||
    !('ready' in value) ||
    typeof value.ready !== 'boolean' ||
    !('paired' in value) ||
    typeof value.paired !== 'boolean'
  )
    throw new Error('Virheellinen laitepalvelun vastaus.');
  if (!value.ready) {
    if (value.paired) throw new Error('Virheellinen laitetila.');
    return { ready: false, paired: false };
  }
  if (!value.paired) return { ready: true, paired: false };
  if (
    !('deviceId' in value) ||
    typeof value.deviceId !== 'string' ||
    !/^[a-f0-9]{32}$/.test(value.deviceId) ||
    !('publicKey' in value) ||
    typeof value.publicKey !== 'string' ||
    !/^[A-Za-z0-9_-]{87}$/.test(value.publicKey) ||
    !('subscribed' in value) ||
    typeof value.subscribed !== 'boolean' ||
    !('preferences' in value)
  )
    throw new Error('Virheellinen laitepalvelun vastaus.');
  return {
    ready: true,
    paired: true,
    deviceId: value.deviceId,
    publicKey: value.publicKey,
    subscribed: value.subscribed,
    preferences: parsePreferences(
      JSON.stringify(value.preferences),
      knownTrailIds,
    ),
  };
}
