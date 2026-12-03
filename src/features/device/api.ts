import { parseMorningSummary } from '../morning/model';
import type { MorningSummary } from '../morning/model';
import { knownTrailIds } from '../trails/catalogue';
import { parsePreferences } from '../trails/model';
import type { Preferences } from '../trails/model';

export type DeviceStatus =
  | { ready: false; signedIn: false }
  | { ready: true; signedIn: false }
  | {
      ready: true;
      signedIn: true;
      deviceId: string;
      email: string;
      preferences: Preferences;
      publicKey: string;
      subscribed: boolean;
      scheduledDelivery: boolean;
      changeDelivery: boolean;
      morningSummary: MorningSummary | null;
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
    !('signedIn' in value) ||
    typeof value.signedIn !== 'boolean'
  )
    throw new Error('Virheellinen laitepalvelun vastaus.');
  if (!value.ready) {
    if (value.signedIn) throw new Error('Virheellinen laitetila.');
    return { ready: false, signedIn: false };
  }
  if (!value.signedIn) return { ready: true, signedIn: false };
  if (
    !('deviceId' in value) ||
    typeof value.deviceId !== 'string' ||
    !/^[a-f0-9]{32}$/.test(value.deviceId) ||
    !('email' in value) ||
    typeof value.email !== 'string' ||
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
    signedIn: true,
    deviceId: value.deviceId,
    email: value.email,
    publicKey: value.publicKey,
    subscribed: value.subscribed,
    scheduledDelivery:
      'scheduledDelivery' in value && value.scheduledDelivery === true,
    changeDelivery: 'changeDelivery' in value && value.changeDelivery === true,
    morningSummary: parseMorningSummary(
      'morningSummary' in value ? value.morningSummary : null,
    ),
    preferences: parsePreferences(
      JSON.stringify(value.preferences),
      knownTrailIds,
    ),
  };
}
