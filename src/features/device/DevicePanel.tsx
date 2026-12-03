import { useEffect, useState } from 'react';
import type { DeviceStatus } from './api';
import { deviceRequest } from './api';
import { decodePublicKey, pushRegistration, pushSupport } from './push';

interface Props {
  device: DeviceStatus | null;
  sync: 'local' | 'pending' | 'saved' | 'error';
  error: string | null;
  signingIn: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  retrySync: () => void;
}

export function DevicePanel({
  device,
  sync,
  error,
  signingIn,
  signIn,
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
      <p className="eyebrow">Tämä puhelin</p>
      <h2 id="device-title">Oma tili ja ilmoitukset</h2>
      {device === null ? (
        <div>
          <p>
            {error
              ? 'Laitteen yhteyttä ei voitu tarkistaa.'
              : 'Tarkistetaan laitteen yhteyttä…'}
          </p>
          {error && (
            <button
              className="button"
              type="button"
              onClick={() => window.location.reload()}
            >
              Yritä yhteyttä uudelleen
            </button>
          )}
        </div>
      ) : !device.ready ? (
        <p>
          Google-kirjautumista valmistellaan. Voit jo valita ja seurata latuja
          tässä selaimessa.
        </p>
      ) : !device.signedIn ? (
        <div>
          <p>
            Kirjaudu Google-tilillä tallentaaksesi ladut ja ilmoitusvalinnat.
            Uusi tili syntyy automaattisesti ensimmäisellä kirjautumisella.
          </p>
          <button
            className="button button-primary"
            type="button"
            disabled={signingIn}
            onClick={() => {
              void signIn();
            }}
          >
            {signingIn ? 'Siirrytään Googleen…' : 'Kirjaudu Googlella'}
          </button>
          <p className="meta">
            Ensimmäisellä kirjautumisella nykyiset latuvalintasi tallentuvat
            tilillesi. Jos sinulla on jo tili, sen tallennetut valinnat
            palautetaan.
          </p>
          <p className="meta">
            Avaa iPhonessa kotivalikon Ladut-kuvake ja kirjaudu siellä, jotta
            voit ottaa ilmoitukset käyttöön samalla puhelimella.
          </p>
        </div>
      ) : (
        <>
          <p className="device-connected">Kirjautunut: {device.email}</p>
          <p className="meta" role="status">
            {sync === 'saved'
              ? 'Latu- ja ilmoitusvalinnat tallennettu tilillesi.'
              : sync === 'pending'
                ? 'Tallennetaan valintoja palvelimelle…'
                : sync === 'error'
                  ? 'Valinnat säilyvät selaimessa ja odottavat tallennusta palvelimelle.'
                  : 'Valinnat tallennetaan tähän selaimeen.'}
          </p>
          {sync === 'error' && (
            <button className="button" type="button" onClick={retrySync}>
              Yritä tallennusta uudelleen
            </button>
          )}
          {support === 'install' ? (
            <p>
              Avaa tämä sovellus iPhonen kotivalikon kuvakkeesta ottaaksesi
              ilmoitukset käyttöön.
            </p>
          ) : support === 'unsupported' ? (
            <p>
              Tämä selain ei tue push-ilmoituksia. Käytä päivitetyn iPhonen
              kotivalikkoon lisättyä sovellusta.
            </p>
          ) : (
            <div className="device-actions">
              <button
                className="button button-primary"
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
                Lähetä testi-ilmoitus
              </button>
            </div>
          )}
          <p className="meta">
            {device.scheduledDelivery
              ? 'Aamukoosteiden ajastin on käynnissä. Kooste lähetetään ensimmäisellä tarkistuksella valitun ajan jälkeen, kerran päivässä. Muutosilmoitukset eivät vielä ole käytössä.'
              : 'Testi-ilmoitukset toimivat. Aamukoosteiden ajastin ei juuri nyt ole käytössä tai sen viimeisintä ajoa ei ole vahvistettu. Pelkkä ajan vaihtaminen ei tällöin lähetä ilmoitusta.'}
          </p>
          <details className="device-disconnect">
            <summary>Kirjaudu ulos tältä laitteelta</summary>
            <p>
              Ilmoitusten lähetys tälle laitteelle loppuu. Latuvalinnat säilyvät
              tässä selaimessa.
            </p>
            <button
              className="button"
              type="button"
              disabled={busy || sync === 'pending'}
              onClick={() => {
                void signOut();
              }}
            >
              Kirjaudu ulos
            </button>
          </details>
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
