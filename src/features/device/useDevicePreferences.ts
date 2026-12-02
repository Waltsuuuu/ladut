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
  const [pairing, setPairing] = useState(false);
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
    if (!current?.paired) return;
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
    if (!deviceRef.current?.paired || !dirty.current || inFlight.current)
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
    void deviceRequest('device')
      .then(parseDeviceStatus)
      .then((status) => {
        if (cancelled) return;
        deviceRef.current = status;
        setDevice(status);
        if (status.paired) {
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
    if (deviceRef.current?.paired) {
      dirty.current = true;
      writeDraft(true);
      setSync('pending');
      schedule();
    }
  }

  async function pair(code: string) {
    setPairing(true);
    setDeviceError(null);
    try {
      const initial = JSON.stringify(preferences.current);
      const status = parseDeviceStatus(
        await deviceRequest('device', 'POST', {
          code,
          preferences: preferences.current,
        }),
      );
      if (!status.paired) throw new Error('Laitteen yhdistäminen epäonnistui.');
      deviceRef.current = status;
      setDevice(status);
      dirty.current = JSON.stringify(preferences.current) !== initial;
      writeDraft(dirty.current);
      setSync(dirty.current ? 'pending' : 'saved');
      if (dirty.current) schedule();
    } catch (error) {
      setDeviceError(
        error instanceof Error
          ? error.message
          : 'Laitteen yhdistäminen epäonnistui.',
      );
    } finally {
      setPairing(false);
    }
  }

  async function unpair() {
    if (inFlight.current) return;
    try {
      await deviceRequest('device', 'DELETE');
      deviceRef.current = { ready: true, paired: false };
      setDevice(deviceRef.current);
      dirty.current = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
      try {
        localStorage.removeItem(SYNC_KEY);
      } catch {
        /* No authentication secrets are in storage. */
      }
      setSync('local');
      setDeviceError(null);
    } catch {
      setDeviceError('Yhteyden katkaisu ei onnistunut. Yritä uudelleen.');
    }
  }

  return {
    preferences: local.preferences,
    save,
    warning: local.warning,
    device,
    sync,
    deviceError,
    pairing,
    pair,
    unpair,
    retrySync: () => {
      void flush.current();
    },
  };
}
