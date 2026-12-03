import { useEffect, useState } from 'react';
import type { DeviceStatus } from './api';
import { deviceRequest } from './api';
import { decodePublicKey, pushRegistration, pushSupport } from './push';

interface Props {
  device: DeviceStatus | null;
  sync: 'local' | 'pending' | 'saved' | 'error';
  error: string | null;
  signOut: () => Promise<void>;
  retrySync: () => void;
}

export function DevicePanel({
  device,
  sync,
  error,
  signOut,
  retrySync,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [notice, setNotice] = useState('');
  const support = pushSupport();
  useEffect(() => {
    let cancelled = false;
    setEnabled(false);
    if (device?.signedIn && device.subscribed && support === 'supported') {
      void navigator.serviceWorker
        .getRegistration('/')
        .then((registration) => registration?.pushManager.getSubscription())
        .then((subscription) => {
          if (!cancelled)
            setEnabled(
              Boolean(subscription) && Notification.permission === 'granted',
            );
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [device, support]);

  async function enable() {
    if (!device?.signedIn || support !== 'supported') return;
    setBusy(true);
    setNotice('');
    try {
      // This call happens directly from the tap, before any asynchronous work.
      const permission = await Notification.requestPermission();
      if (permission !== 'granted')
        throw new Error(
          'Ilmoituslupaa ei annettu. Voit sallia ilmoitukset iPhonen asetuksista.',
        );
      const registration = await pushRegistration();
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodePublicKey(device.publicKey),
        }));
      await deviceRequest('push', 'POST', {
        subscription: subscription.toJSON(),
      });
      setEnabled(true);
      setNotice(
        'Ilmoitustilaus tallennettu. Lähetä seuraavaksi testi-ilmoitus.',
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : 'Ilmoituksia ei voitu ottaa käyttöön.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setNotice('');
    try {
      await deviceRequest('push', 'DELETE');
      setEnabled(false);
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) await subscription.unsubscribe();
      setNotice('Ilmoitusten lähetys tälle laitteelle on pois käytöstä.');
    } catch {
      setNotice('Tarkista yhteys ja yritä uudelleen.');
    } finally {
      setBusy(false);
    }
  }

  async function testPush() {
    setBusy(true);
    setNotice('');
    try {
      await deviceRequest('push-test', 'POST');
      setNotice(
        'Testi lähetetty ilmoituspalveluun. Tarkista puhelimesi ilmoitukset.',
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Testi epäonnistui.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="device-panel" aria-labelledby="device-title">
      <h3 id="device-title">Tili ja ilmoitukset</h3>
      {device?.signedIn && (
        <>
          <p className="device-connected">{device.email}</p>
          <p className="meta" role="status">
            {sync === 'pending'
              ? 'Tallennetaan…'
              : sync === 'error'
                ? 'Tallennus odottaa yhteyttä.'
                : 'Valinnat tallennettu tilillesi.'}
          </p>
          {sync === 'error' && (
            <button className="button" type="button" onClick={retrySync}>
              Yritä uudelleen
            </button>
          )}
          {support === 'install' ? (
            <p className="meta">
              Ota ilmoitukset käyttöön avaamalla Ladut iPhonen kotivalikosta.
            </p>
          ) : support === 'unsupported' ? (
            <p className="meta">Tämä selain ei tue ilmoituksia.</p>
          ) : (
            <div className="device-actions">
              <button
                className="button"
                type="button"
                disabled={busy}
                onClick={() => {
                  void (enabled ? disable() : enable());
                }}
              >
                {busy
                  ? 'Odota hetki…'
                  : enabled
                    ? 'Poista ilmoitukset käytöstä'
                    : 'Ota ilmoitukset käyttöön'}
              </button>
              <button
                className="button"
                type="button"
                disabled={!enabled || busy}
                onClick={() => {
                  void testPush();
                }}
              >
                Testaa ilmoitusta
              </button>
            </div>
          )}
          <p className="meta">
            {device.changeDelivery
              ? 'Muutosilmoitusten ajastin käytössä. Hiljainen aika määräytyy yllä olevista asetuksista.'
              : 'Muutosilmoitusten ajastin ei juuri nyt vastaa.'}
          </p>
          {!device.scheduledDelivery && (
            <p className="report-warning-text">
              Aamukoosteen ajastin ei juuri nyt vastaa.
            </p>
          )}
          <button
            className="button button-danger sign-out"
            type="button"
            disabled={busy || sync === 'pending'}
            onClick={() => {
              void signOut();
            }}
          >
            Kirjaudu ulos
          </button>
        </>
      )}
      {error && (
        <p className="storage-warning" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="device-message" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
