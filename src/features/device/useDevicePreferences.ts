import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '../trails/usePreferences';
import type { Preferences } from '../trails/model';
import { deviceRequest, parseDeviceStatus } from './api';
import type { DeviceStatus } from './api';
import { keepLocalDraft, parseSyncDraft, SYNC_KEY } from './sync';

export function useDevicePreferences() {
  const local = usePreferences();
  const [device, setDevice] = useState<DeviceStatus | null>(null);
  const [sync, setSync] = useState<'local' | 'pending' | 'saved' | 'error'>(
    'local',
  );
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const preferences = useRef(local.preferences);
  const saveLocal = useRef(local.save);
  saveLocal.current = local.save;
  const deviceRef = useRef<DeviceStatus | null>(null);
  const dirty = useRef(false);
  const edits = useRef(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const timer = useRef<number | null>(null);
  const flush = useRef<() => Promise<void>>(async () => {});

  function writeDraft(pending: boolean) {
    const current = deviceRef.current;
    if (!current?.signedIn) return;
    try {
      localStorage.setItem(
        SYNC_KEY,
        JSON.stringify({ deviceId: current.deviceId, pending }),
      );
    } catch {
      /* Local preference hook reports storage failures. */
    }
  }

  function schedule() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void flush.current();
    }, 600);
  }

  flush.current = async () => {
    if (!deviceRef.current?.signedIn || !dirty.current || inFlight.current)
      return;
    inFlight.current = true;
    const sent = JSON.stringify(preferences.current);
    if (mounted.current) setSync('pending');
    let success = false;
    try {
      await deviceRequest('device', 'PUT', { preferences: JSON.parse(sent) });
      success = true;
      // A newer edit made while this request was running must be sent afterwards.
      if (JSON.stringify(preferences.current) === sent) {
        dirty.current = false;
        if (mounted.current) writeDraft(false);
        if (mounted.current) setSync('saved');
      }
      if (mounted.current) setDeviceError(null);
    } catch (error) {
      if (mounted.current) {
        setSync('error');
        setDeviceError(
          error instanceof Error
            ? error.message
            : 'Valinnat odottavat yhteyttä palvelimeen.',
        );
      }
    } finally {
      inFlight.current = false;
      if (success && dirty.current && mounted.current) schedule();
    }
  };

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    const startEdits = edits.current;
    const login = new URL(window.location.href);
    if (login.searchParams.has('login')) {
      if (login.searchParams.get('login') === 'failed')
        setDeviceError(
          'Google-kirjautuminen ei onnistunut tai se peruutettiin. Yritä uudelleen.',
        );
      login.searchParams.delete('login');
      window.history.replaceState(
        null,
        '',
        login.pathname + login.search + login.hash,
      );
    }
    void deviceRequest('device')
      .then(parseDeviceStatus)
      .then((status) => {
        if (cancelled) return;
        deviceRef.current = status;
        setDevice(status);
        if (status.signedIn) {
          let draft = null;
          try {
            draft = parseSyncDraft(localStorage.getItem(SYNC_KEY));
          } catch {
            /* Optional metadata. */
          }
          if (
            keepLocalDraft(draft, status.deviceId, edits.current !== startEdits)
          ) {
            dirty.current = true;
            writeDraft(true);
            schedule();
          } else {
            preferences.current = status.preferences;
            saveLocal.current(status.preferences);
            setSync('saved');
            writeDraft(false);
          }
        }
      })
      .catch(() => {
        if (!cancelled)
          setDeviceError(
            'Laitepalveluun ei saatu yhteyttä. Valinnat säilyvät tässä selaimessa.',
          );
      });
    const online = () => {
      void flush.current();
    };
    window.addEventListener('online', online);
    return () => {
      cancelled = true;
      mounted.current = false;
      window.removeEventListener('online', online);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  function save(next: Preferences) {
    preferences.current = next;
    ++edits.current;
    local.save(next);
    if (deviceRef.current?.signedIn) {
      dirty.current = true;
      writeDraft(true);
      setSync('pending');
      schedule();
    }
  }

  async function signIn() {
    setSigningIn(true);
    setDeviceError(null);
    try {
      const response = await deviceRequest('auth', 'POST', {
        preferences: preferences.current,
      });
      if (
        !response ||
        typeof response !== 'object' ||
        !('url' in response) ||
        typeof response.url !== 'string'
      )
        throw new Error('Kirjautumista ei voitu aloittaa.');
      const url = new URL(response.url);
      if (
        url.origin !== 'https://accounts.google.com' ||
        url.pathname !== '/o/oauth2/v2/auth'
      )
        throw new Error('Virheellinen kirjautumisosoite.');
      window.location.assign(url.href);
    } catch (error) {
      setDeviceError(
        error instanceof Error ? error.message : 'Kirjautuminen epäonnistui.',
      );
      setSigningIn(false);
    }
  }

  async function signOut() {
    if (inFlight.current) return;
    try {
      await deviceRequest('device', 'DELETE');
      deviceRef.current = { ready: true, signedIn: false };
      setDevice(deviceRef.current);
      dirty.current = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
      try {
        localStorage.removeItem(SYNC_KEY);
      } catch {
        /* No authentication secrets are in storage. */
      }
      setSync('local');
      // Server subscription is already removed. Browser cleanup is best effort.
      void navigator.serviceWorker
        ?.getRegistration('/')
        .then(async (registration) => {
          await (
            await registration?.pushManager.getSubscription()
          )?.unsubscribe();
        })
        .catch(() => {});
      setDeviceError(null);
    } catch {
      setDeviceError('Uloskirjautuminen ei onnistunut. Yritä uudelleen.');
    }
  }

  function updateSubscription(subscribed: boolean) {
    const current = deviceRef.current;
    if (!current?.signedIn) return;
    deviceRef.current = { ...current, subscribed };
    setDevice(deviceRef.current);
  }

  return {
    preferences: local.preferences,
    save,
    warning: local.warning,
    device,
    sync,
    deviceError,
    signingIn,
    signIn,
    signOut,
    updateSubscription,
    retrySync: () => {
      void flush.current();
    },
  };
}
