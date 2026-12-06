import { useEffect, useState } from 'react';
import {
  catalogueRetrievedOn,
  cityName,
  knownTrailIds,
  locationsRetrievedOn,
  trailById,
} from '../features/trails/catalogue';
import {
  addTrail,
  isTime,
  morningTrailCount,
  deviceTimeZone,
  updateSchedule,
  removeTrail,
  restoreTrail,
  updateNotifications,
} from '../features/trails/model';
import type { SavedTrail } from '../features/trails/model';
import { TrailCard } from '../features/trails/TrailCard';
import { RemovalNotice } from '../features/trails/RemovalNotice';
import { TrailPicker } from '../features/trails/TrailPicker';
import { FavouriteControls } from '../features/trails/FavouriteControls';
import {
  useFavouriteLocation,
  useFavouriteView,
} from '../features/trails/useFavouriteView';
import {
  currentLocation,
  distanceKm,
  moveTrail,
  orderLabels,
  visibleFavourites,
} from '../features/trails/ordering';
import type { FavouriteView } from '../features/trails/ordering';
import { useDevicePreferences } from '../features/device/useDevicePreferences';
import { DevicePanel } from '../features/device/DevicePanel';
import { NotificationNotice } from '../features/device/NotificationNotice';
import { useNotificationStatus } from '../features/device/useNotificationStatus';
import { useTrailReports } from '../features/trails/useTrailReports';
import { Dialog } from './Dialog';
import { Icon } from './Icon';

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
    updateSubscription,
  } = useDevicePreferences();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [removed, setRemoved] = useState<{
    trail: SavedTrail;
    index: number;
  } | null>(null);
  const [message, setMessage] = useState('');
  const signedIn = device?.signedIn === true;
  const owner = device?.signedIn ? device.deviceId : null;
  const favouriteView = useFavouriteView(owner);
  const view = favouriteView.view;
  const location = useFavouriteLocation(owner);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const notifications = useNotificationStatus(device);
  const selectedIds = new Set(preferences.trails.map((trail) => trail.trailId));
  const { snapshot, loading, error, refresh } = useTrailReports(
    signedIn && preferences.trails.length > 0,
  );
  const reportsById = new Map(
    snapshot?.reports.map((report) => [report.id, report]),
  );
  const refreshFailed = Boolean(error || snapshot?.isFallback);
  const position = currentLocation(location.location, now);
  const visible = visibleFavourites(
    preferences.trails,
    trailById,
    reportsById,
    view,
    position,
    now,
    refreshFailed,
  );
  const viewLabel = [
    view.order !== 'manual' ? orderLabels[view.order] : '',
    view.city !== 'all'
      ? `${cityName(view.city)} · ${visible.length}/${preferences.trails.length} latua`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  function changeView(next: FavouriteView) {
    favouriteView.save(next);
    if (next.order !== view.order) {
      if (next.order === 'nearest') location.request();
      else location.clear();
    }
  }

  return (
    <main
      className={`app-shell ${signedIn ? 'dashboard-shell' : 'welcome-shell'}`}
    >
      <header className="app-header">
        <div className="brand">
          <img
            src="/icons/apple-touch-icon.png"
            alt=""
            width="40"
            height="40"
          />
          <h1>Ladut</h1>
        </div>
        {signedIn && (
          <button
            type="button"
            className="button icon-button"
            aria-label="Avaa asetukset"
            onClick={() => setSettingsOpen(true)}
          >
            <Icon name="settings" />
          </button>
        )}
      </header>
      {device?.signedIn && notifications.enabled === false && (
        <NotificationNotice
          key={device.deviceId}
          deviceId={device.deviceId}
          support={notifications.support}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}
      {warning && (
        <p className="storage-warning" role="alert">
          {warning}
        </p>
      )}
      {!signedIn ? (
        <section className="sign-in" aria-labelledby="sign-in-title">
          <h2 id="sign-in-title">
            Viimeisimmät latutiedot.
            <br />
            Helposti.
          </h2>
          {device === null ? (
            <p role="status">
              {deviceError
                ? 'Yhteyttä ei saatu.'
                : 'Tarkistetaan kirjautumista…'}
            </p>
          ) : !device.ready ? (
            <p role="status">Kirjautuminen ei ole juuri nyt käytettävissä.</p>
          ) : (
            <button
              className="button google-button"
              type="button"
              disabled={signingIn}
              onClick={() => {
                void signIn();
              }}
            >
              <span className="google-mark" aria-hidden="true">
                G
              </span>
              {signingIn ? 'Siirrytään Googleen…' : 'Kirjaudu Googlella'}
            </button>
          )}
          {deviceError && (
            <>
              <p className="report-warning-text" role="alert">
                {deviceError}
              </p>
              {device === null && (
                <button
                  className="button"
                  type="button"
                  onClick={() => window.location.reload()}
                >
                  Yritä uudelleen
                </button>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <section aria-labelledby="saved-trails-heading">
            <div className="section-header">
              <h2 id="saved-trails-heading">
                Omat ladut{' '}
                <span className="trail-count">{preferences.trails.length}</span>
              </h2>
              <div className="section-actions">
                {preferences.trails.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="button icon-button button-quiet favourite-filter"
                      data-active={
                        view.order !== 'manual' || view.city !== 'all'
                      }
                      onClick={() => setViewOpen(true)}
                      aria-label="Suodata ja järjestä omia latuja"
                      aria-haspopup="dialog"
                    >
                      <Icon name="filter" />
                    </button>
                    <button
                      type="button"
                      className="button icon-button button-quiet"
                      disabled={loading}
                      onClick={refresh}
                      aria-label="Päivitä latutiedot"
                    >
                      <Icon name="refresh" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => setPickerOpen(true)}
                >
                  <Icon name="plus" />
                  Lisää latu
                </button>
              </div>
            </div>
            {preferences.trails.length > 0 && viewLabel && (
              <div className="favourite-view-status">
                <p className="meta">{viewLabel}</p>
                {view.city !== 'all' && (
                  <button
                    type="button"
                    className="button button-quiet button-small"
                    onClick={() => changeView({ ...view, city: 'all' })}
                  >
                    Poista suodatus
                  </button>
                )}
              </div>
            )}
            {favouriteView.warning && (
              <p className="storage-warning" role="alert">
                {favouriteView.warning}
              </p>
            )}
            {view.order === 'nearest' && preferences.trails.length > 0 && (
              <div className="favourite-location">
                <p className="meta" role="status">
                  {location.pending
                    ? 'Haetaan sijaintia… Näytetään oma järjestys.'
                    : position
                      ? `Linnuntietä · sijainnin tarkkuus noin ${Math.max(1, Math.round(position.accuracy))} m.`
                      : location.error ||
                        (location.location
                          ? 'Sijainti vanheni. Näytetään oma järjestys.'
                          : 'Käytä sijaintiasi lähimpien latujen järjestämiseen. Näytetään oma järjestys.')}
                </p>
                <button
                  type="button"
                  className="button button-quiet button-small"
                  disabled={location.pending}
                  onClick={location.request}
                >
                  {position ? 'Päivitä sijainti' : 'Käytä sijaintia'}
                </button>
                <p className="meta">
                  Ladun piste: Palvelukartta · {locationsRetrievedOn}.
                  Tuntemattomat sijainnit lopussa.
                </p>
              </div>
            )}
            {(view.order === 'condition' || view.order === 'groomed') && (
              <p className="meta favourite-order-note">
                {refreshFailed
                  ? 'Raporttien päivitys ei onnistunut. Näytetään oma järjestys.'
                  : 'Vanhat, puuttuvat ja tuntemattomat tiedot näytetään lopussa. Järjestys perustuu lähderaportteihin.'}
              </p>
            )}
            <p className="sr-only" role="status">
              {loading ? 'Päivitetään latutietoja…' : message}
            </p>
            {(sync === 'error' || deviceError) && (
              <div className="undo-notice" role="alert">
                <span>
                  {sync === 'error'
                    ? 'Valintoja ei voitu tallentaa tilillesi.'
                    : deviceError}
                </span>
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={
                    sync === 'error' ? retrySync : () => setSettingsOpen(true)
                  }
                >
                  {sync === 'error' ? 'Yritä uudelleen' : 'Asetukset'}
                </button>
              </div>
            )}
            {refreshFailed && (
              <p className="storage-warning" role="alert">
                {snapshot
                  ? 'Päivitys ei onnistunut. Näytetään aiemmin haetut raportit.'
                  : error}
              </p>
            )}
            {removed && (
              <RemovalNotice
                key={removed.trail.trailId}
                name={trailById.get(removed.trail.trailId)?.name ?? 'Latu'}
                onDismiss={() => setRemoved(null)}
                onUndo={() => {
                  save(restoreTrail(preferences, removed.trail, removed.index));
                  setRemoved(null);
                  setMessage('Latu palautettu.');
                }}
              />
            )}
            {preferences.trails.length === 0 ? (
              <div className="empty-state">
                <h3>Ei vielä omia latuja</h3>
                <p>Lisää seurattavat ladut yllä olevasta painikkeesta.</p>
              </div>
            ) : (
              <div className="trail-list">
                {visible.map((saved) => {
                  const trail = trailById.get(saved.trailId);
                  if (!trail) return null;
                  return (
                    <div className="favourite-trail" key={trail.id}>
                      {view.order === 'nearest' && position && (
                        <p className="trail-distance meta">
                          {trail.location
                            ? `Noin ${new Intl.NumberFormat('fi-FI', { maximumFractionDigits: 1 }).format(distanceKm(position.point, trail.location))} km linnuntietä`
                            : 'Ladun sijainti puuttuu'}
                        </p>
                      )}
                      <TrailCard
                        trail={trail}
                        saved={saved}
                        report={reportsById.get(trail.id)}
                        loading={loading}
                        hasSnapshot={snapshot !== null}
                        refreshFailed={refreshFailed}
                        onChange={(patch) => {
                          save(
                            updateNotifications(preferences, trail.id, patch),
                          );
                          setMessage('Ilmoitusasetukset tallennettu.');
                        }}
                        onRemove={() => {
                          save(removeTrail(preferences, trail.id));
                          setRemoved({
                            trail: saved,
                            index: preferences.trails.findIndex(
                              (item) => item.trailId === saved.trailId,
                            ),
                          });
                          setMessage('');
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            {preferences.trails.length > 0 && visible.length === 0 && (
              <div className="empty-state">
                <h3>Ei latuja tällä suodatuksella</h3>
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => changeView({ ...view, city: 'all' })}
                >
                  Näytä kaikki omat ladut
                </button>
              </div>
            )}
          </section>
          {viewOpen && (
            <FavouriteControls
              view={view}
              trails={preferences.trails}
              onChange={changeView}
              onMove={(id, direction) =>
                save(moveTrail(preferences, id, direction))
              }
              onReorder={(trails) => save({ ...preferences, trails })}
              onClose={() => setViewOpen(false)}
            />
          )}
          {settingsOpen && (
            <Dialog title="Asetukset" onClose={() => setSettingsOpen(false)}>
              {preferences.timeZone !== deviceTimeZone() && (
                <div className="settings-section">
                  <p className="meta">
                    Aikataulu on tallennettu eri aikavyöhykkeelle.
                  </p>
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => save(updateSchedule(preferences, {}))}
                  >
                    Käytä tämän laitteen aikaa
                  </button>
                </div>
              )}
              <section
                className="settings-section"
                aria-labelledby="morning-heading"
              >
                <h3 id="morning-heading">Päivän latutilanne</h3>
                <label className="morning-time">
                  <span>Lähetysaika</span>
                  <input
                    type="time"
                    required
                    value={preferences.morningTime}
                    onChange={(event) => {
                      if (isTime(event.target.value))
                        save(
                          updateSchedule(preferences, {
                            morningTime: event.target.value,
                          }),
                        );
                    }}
                  />
                </label>
                <p className="meta">
                  {morningTrailCount(preferences) === 1
                    ? '1 latu mukana'
                    : `${morningTrailCount(preferences)} latua mukana`}
                </p>
                <p className="meta">
                  Päivittäinen viesti valitsemiesi latujen tilanteesta. Valitse
                  mukaan otettavat ladut niiden omista asetuksista.
                </p>
              </section>
              <section
                className="settings-section"
                aria-labelledby="quiet-heading"
              >
                <h3 id="quiet-heading">Muutosilmoitusten hiljainen aika</h3>
                <label className="morning-time">
                  <span>Alkaa</span>
                  <input
                    type="time"
                    required
                    value={preferences.quietStart}
                    onChange={(event) => {
                      if (isTime(event.target.value))
                        save(
                          updateSchedule(preferences, {
                            quietStart: event.target.value,
                          }),
                        );
                    }}
                  />
                </label>
                <label className="morning-time">
                  <span>Päättyy</span>
                  <input
                    type="time"
                    required
                    value={preferences.quietEnd}
                    onChange={(event) => {
                      if (isTime(event.target.value))
                        save(
                          updateSchedule(preferences, {
                            quietEnd: event.target.value,
                          }),
                        );
                    }}
                  />
                </label>
                <p className="meta">
                  Kunto- ja huoltoilmoitukset odottavat hiljaisen ajan loppuun.
                  Päivän latutilanne lähetetään silti ajallaan.
                </p>
                <p className="meta">
                  Poista hiljainen aika asettamalla sama alku- ja loppuaika.
                </p>
              </section>
              <DevicePanel
                device={device}
                sync={sync}
                error={deviceError}
                signOut={async () => {
                  await signOut();
                  setSettingsOpen(false);
                }}
                retrySync={retrySync}
                notificationsEnabled={notifications.enabled}
                onSubscriptionChange={updateSubscription}
              />
              <div className="source-attribution">
                <p>
                  Lähde:{' '}
                  <a
                    href="https://servicemap.hel.fi/fi/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Helsingin kaupungin Palvelukartta
                  </a>{' '}
                  ·{' '}
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/deed.fi"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 4.0
                  </a>
                </p>
                <p>Latuluettelo {catalogueRetrievedOn}</p>
              </div>
            </Dialog>
          )}
          {pickerOpen && (
            <TrailPicker
              selectedIds={selectedIds}
              onClose={() => setPickerOpen(false)}
              onAdd={(id) => {
                if (!knownTrailIds.has(id)) return;
                save(addTrail(preferences, id));
                if (removed?.trail.trailId === id) setRemoved(null);
                setMessage('Latu lisätty.');
              }}
            />
          )}
        </>
      )}
    </main>
  );
}
