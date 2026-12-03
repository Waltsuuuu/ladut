import { useEffect, useState } from 'react';
import type { DeviceStatus } from './api';
import { notificationsEnabled, pushSupport } from './push';

export function useNotificationStatus(device: DeviceStatus | null) {
  // Unknown while checking: do not incorrectly advertise notifications as off.
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const support = pushSupport();
  useEffect(() => {
    let cancelled = false;
    let check = 0;
    setEnabled(null);
    async function refresh() {
      const current = ++check;
      if (!device?.signedIn) return;
      try {
        const next = await notificationsEnabled(device.subscribed);
        if (!cancelled && current === check) setEnabled(next);
      } catch {
        if (!cancelled && current === check) setEnabled(null);
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    void refresh();
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [device]);
  return { enabled, support };
}
