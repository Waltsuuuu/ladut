import { MorningReceipt } from '../features/morning/MorningReceipt';
import { useState } from 'react';
import {
  catalogueRetrievedOn,
  knownTrailIds,
  trailById,
} from '../features/trails/catalogue';
import {
  addTrail,
  isTime,
  morningTrailCount,
  removeTrail,
  restoreTrail,
  updateNotifications,
} from '../features/trails/model';
import type { SavedTrail } from '../features/trails/model';
import { TrailCard } from '../features/trails/TrailCard';
import { TrailPicker } from '../features/trails/TrailPicker';
import { useDevicePreferences } from '../features/device/useDevicePreferences';
import { DevicePanel } from '../features/device/DevicePanel';
import { useTrailReports } from '../features/trails/useTrailReports';
import { formatReportTime } from '../features/trails/reports';

export function App() {
  const {
    preferences,
    save,
    warning,
    device,
    sync,
    deviceError,
    signingIn,
    signIn,
    signOut,
    retrySync,
  } = useDevicePreferences();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [removed, setRemoved] = useState<{
    trail: SavedTrail;
    index: number;
  } | null>(null);
  const [message, setMessage] = useState('');
  const selectedIds = new Set(preferences.trails.map((trail) => trail.trailId));
  const morningCount = morningTrailCount(preferences);
  const { snapshot, loading, error, refresh } = useTrailReports(
    preferences.trails.length > 0,
  );
  const reportsById = new Map(
    snapshot?.reports.map((report) => [report.id, report]),
  );
  const refreshFailed = Boolean(error || snapshot?.isFallback);

  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="eyebrow">
          Antin ladut <span aria-hidden="true">/</span> Helsinki & Vantaa
        </p>
        <h1>Omat ladut.</h1>
        <p>
          Vähemmän etsimistä.
          <br />
          Enemmän aikaa ladulla.
        </p>
      </header>
      <aside className="setup-notice">
        <strong>Latutilanne lähteen viimeisimmän raportin mukaan.</strong>
        <p>
          Näet raportin ajankohdan jokaisella ladulla. Kirjaudu Google-tilillä
          ja ota ilmoitukset käyttöön saadaksesi aamukoosteen valitsemistasi
          laduista. Muutosilmoitukset eivät vielä ole käytössä.
        </p>
      </aside>
      {warning && (
        <p className="storage-warning" role="alert">
          {warning}
        </p>
      )}
      <DevicePanel
        device={device}
        sync={sync}
        error={deviceError}
        signingIn={signingIn}
        signIn={signIn}
        signOut={signOut}
        retrySync={retrySync}
      />
      <section className="morning-summary" aria-labelledby="morning-heading">
        <div>
          <p className="eyebrow">Hyvää huomenta</p>
          <h2 id="morning-heading">Päivän ladut yhdessä koosteessa</h2>
          <p>
            {morningCount > 0
              ? `${morningCount === 1 ? '1 valittu latu' : `${morningCount} valittua latua`} · aamukoosteeseen`
              : 'Valitse koosteeseen ladut niiden ilmoitusasetuksista.'}
          </p>
        </div>
        <label className="morning-time">
          <span>Lähetysaika</span>
          <input
            type="time"
            aria-describedby="morning-timezone"
            value={preferences.morningTime}
            required
            onChange={(event) => {
              if (isTime(event.target.value))
                save({ ...preferences, morningTime: event.target.value });
            }}
          />
          <small id="morning-timezone">Suomen aikaa</small>
          <small>
            {device?.signedIn && device.scheduledDelivery && device.subscribed
              ? 'Aamukooste lähetetään kerran päivässä valitun ajan jälkeen. Ajan vaihtaminen ei lähetä toista koostetta samana päivänä.'
              : 'Ajan valitseminen tallentaa toiveesi. Automaattinen lähetys edellyttää kirjautumista, ilmoituslupaa ja käynnissä olevaa ajastinta.'}
          </small>
        </label>
      </section>
      <MorningReceipt
        summary={device?.signedIn ? device.morningSummary : null}
      />
      <section aria-labelledby="saved-trails-heading">
        <div className="section-header">
          <h2 id="saved-trails-heading">
            Seurattavat ladut{' '}
            <span className="trail-count">{preferences.trails.length}</span>
          </h2>
          <button
            type="button"
            className="button button-primary"
            onClick={() => setPickerOpen(true)}
          >
            ＋ Lisää latu
          </button>
        </div>
        <div className="saved-feedback" role="status">
          {message}
        </div>
        {preferences.trails.length > 0 && (
          <div className="reports-toolbar">
            <div role="status">
              <p className="meta">
                {loading
                  ? 'Päivitetään latutietoja…'
                  : snapshot
                    ? `Tiedot haettu ${formatReportTime(snapshot.fetchedAt)}`
                    : 'Latutietoja ei ole saatavilla'}
              </p>
              {refreshFailed && (
                <p className="report-warning-text">
                  {snapshot
                    ? 'Päivitys ei onnistunut. Näytetään aiemmin haetut raportit.'
                    : error}
                </p>
              )}
            </div>
            <button
              type="button"
              className="button button-quiet"
              disabled={loading}
              onClick={refresh}
            >
              Päivitä tiedot
            </button>
          </div>
        )}
        {removed && (
          <div className="undo-notice">
            <span>{trailById.get(removed.trail.trailId)?.name} poistettu.</span>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => {
                save(restoreTrail(preferences, removed.trail, removed.index));
                setRemoved(null);
                setMessage('Latu ja sen ilmoitusasetukset palautettu.');
              }}
            >
              Kumoa
            </button>
          </div>
        )}
        {preferences.trails.length === 0 ? (
          <div className="empty-state">
            <span className="empty-symbol" aria-hidden="true">
              ❄
            </span>
            <h3>Mistä lähdet hiihtämään?</h3>
            <p>
              Lisää suosikkilatusi Helsingistä ja Vantaalta. Valitse sitten,
              mistä haluat ilmoituksen.
            </p>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setPickerOpen(true)}
            >
              Lisää ensimmäinen latu
            </button>
          </div>
        ) : (
          <div className="trail-list">
            {preferences.trails.map((saved, index) => {
              const trail = trailById.get(saved.trailId);
              if (!trail) return null;
              return (
                <TrailCard
                  key={trail.id}
                  trail={trail}
                  saved={saved}
                  report={reportsById.get(trail.id)}
                  loading={loading}
                  hasSnapshot={snapshot !== null}
                  refreshFailed={refreshFailed}
                  onChange={(patch) => {
                    save(updateNotifications(preferences, trail.id, patch));
                    setMessage(`${trail.name}: ilmoitusvalinnat tallennettu.`);
                  }}
                  onRemove={() => {
                    save(removeTrail(preferences, trail.id));
                    setRemoved({ trail: saved, index });
                    setMessage('');
                  }}
                />
              );
            })}
          </div>
        )}
      </section>
      <footer>
        <p>
          {device?.signedIn
            ? 'Latuvalinnat tallennetaan Google-tiliisi liitetylle Ladut-tilille. Ilmoituslupa annetaan erikseen jokaisella puhelimella.'
            : 'Valinnat tallennetaan tähän selaimeen. Kirjaudu Googlella tallentaaksesi ne tilillesi.'}
        </p>
        <p>
          Lähde:{' '}
          <a href="https://servicemap.hel.fi" target="_blank" rel="noreferrer">
            Helsingin kaupungin palvelukartta
          </a>{' '}
          ·{' '}
          <a
            href="https://creativecommons.org/licenses/by/4.0/deed.fi"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          . Latuluettelo päivitetty{' '}
          {new Intl.DateTimeFormat('fi-FI').format(
            new Date(`${catalogueRetrievedOn}T12:00:00Z`),
          )}
        </p>
      </footer>
      {pickerOpen && (
        <TrailPicker
          selectedIds={selectedIds}
          onClose={() => setPickerOpen(false)}
          onAdd={(id) => {
            if (!knownTrailIds.has(id)) return;
            save(addTrail(preferences, id));
            if (removed?.trail.trailId === id) setRemoved(null);
            setMessage('Latu lisätty. Voit muuttaa sen ilmoitusasetuksia.');
          }}
        />
      )}
    </main>
  );
}
