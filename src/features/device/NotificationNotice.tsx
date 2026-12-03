import { useCallback, useState } from 'react';
import { Icon } from '../../app/Icon';
import { useSwipeDismiss } from '../../app/useSwipeDismiss';
import type { pushSupport } from './push';

export function NotificationNotice({
  deviceId,
  support,
  onOpenSettings,
}: {
  deviceId: string;
  support: ReturnType<typeof pushSupport>;
  onOpenSettings: () => void;
}) {
  const storageKey = `ladut.notification-notice-dismissed.${deviceId}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // Dismissal still works in memory when browser storage is unavailable.
    }
  }, [storageKey]);
  const swipe = useSwipeDismiss(dismiss);
  if (dismissed) return null;

  return (
    <div className="notification-notice-wrap">
      <section
        className="notification-notice"
        aria-labelledby="notification-notice-title"
        data-dragging={swipe.dragging}
        data-leaving={swipe.leaving}
        style={swipe.style}
        {...swipe.handlers}
      >
        <button
          type="button"
          className="button button-quiet icon-button notification-notice-close"
          aria-label="Sulje ilmoitusmuistutus"
          onClick={dismiss}
          disabled={swipe.leaving}
        >
          <Icon name="close" />
        </button>
        <h2 id="notification-notice-title">Ota ilmoitukset käyttöön</h2>
        <p>
          Saat valitsemiesi latujen päivitykset ja päivän latutilanteen
          puhelimeesi. Avaa ilmoitusasetukset yläkulman rattaasta.
        </p>
        {support === 'install' && (
          <p>
            Lisää Ladut ensin iPhonen kotivalikkoon ja avaa sovellus sieltä.
          </p>
        )}
        {support === 'unsupported' && (
          <p>Ilmoitukset tarvitsevat niitä tukevan selaimen.</p>
        )}
        <button
          type="button"
          className="button"
          onClick={onOpenSettings}
          disabled={swipe.leaving}
        >
          <Icon name="settings" />
          Avaa ilmoitusasetukset
        </button>
      </section>
    </div>
  );
}
