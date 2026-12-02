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
import { usePreferences } from '../features/trails/usePreferences';

export function App() {
  const { preferences, save, warning } = usePreferences();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [removed, setRemoved] = useState<{
    trail: SavedTrail;
    index: number;
  } | null>(null);
  const [message, setMessage] = useState('');
  const selectedIds = new Set(preferences.trails.map((trail) => trail.trailId));
  const morningCount = morningTrailCount(preferences);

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
        <strong>Omat valinnat, valmiina talveen.</strong>
        <p>
          Voit tallentaa ladut ja ilmoitustoiveet. Kuntotiedot ja ilmoitusten
          lähetys eivät ole vielä käytössä.
        </p>
      </aside>
      {warning && (
        <p className="storage-warning" role="alert">
          {warning}
        </p>
      )}
      <section className="morning-summary" aria-labelledby="morning-heading">
        <div>
          <p className="eyebrow">Hyvää huomenta</p>
          <h2 id="morning-heading">Päivän ladut yhdessä koosteessa</h2>
          <p>
            {morningCount > 0
              ? `${morningCount === 1 ? '1 valittu latu' : `${morningCount} valittua latua`} · joka aamu`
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
        </label>
      </section>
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
          Valinnat tallennetaan tähän selaimeen. Ne eivät vielä siirry muihin
          laitteisiin.
        </p>
        <p>
          Latuluettelo: Helsingin kaupungin palvelukartta ·{' '}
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
