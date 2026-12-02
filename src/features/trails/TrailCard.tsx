import { cityName } from './catalogue';
import type { SavedTrail, Trail, TrailNotifications } from './model';
import { TrailCondition } from './TrailCondition';
import type { TrailReport } from './reports';

interface Props {
  trail: Trail;
  saved: SavedTrail;
  onChange: (patch: Partial<TrailNotifications>) => void;
  onRemove: () => void;
  report: TrailReport | undefined;
  loading: boolean;
  hasSnapshot: boolean;
  refreshFailed: boolean;
}

export function TrailCard({
  trail,
  saved,
  onChange,
  onRemove,
  report,
  loading,
  hasSnapshot,
  refreshFailed,
}: Props) {
  const n = saved.notifications;
  const summary = !n.enabled
    ? 'Ilmoitukset tauolla'
    : [
        n.morning && 'Aamukooste',
        n.maintenance && 'Huolto',
        n.condition && 'Kunto',
      ]
        .filter(Boolean)
        .join(' · ') || 'Ei ilmoituksia valittu';
  return (
    <article className="trail-card" aria-labelledby={`trail-${trail.id}`}>
      <div className="trail-card-header">
        <div>
          <p className="eyebrow">{cityName(trail.municipality)}</p>
          <h2 id={`trail-${trail.id}`}>{trail.name}</h2>
        </div>
        <button
          type="button"
          className="button button-quiet remove-button"
          onClick={onRemove}
          aria-label={`Poista: ${trail.name}`}
        >
          Poista
        </button>
      </div>
      <TrailCondition
        trailId={trail.id}
        report={report}
        loading={loading}
        hasSnapshot={hasSnapshot}
        refreshFailed={refreshFailed}
      />
      <details className="trail-notifications">
        <summary>
          <span>
            Ilmoitusasetukset
            <span className="notification-summary">{summary}</span>
          </span>
          <span className="details-chevron" aria-hidden="true">
            ⌄
          </span>
        </summary>
        <div className="notification-options">
          <label className="toggle-row master-toggle">
            <span>
              <strong>Ilmoitukset tälle ladulle</strong>
              <small>Voit pitää tauon säilyttäen valinnat.</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={n.enabled}
              onChange={(event) => onChange({ enabled: event.target.checked })}
            />
          </label>
          <fieldset disabled={!n.enabled}>
            <legend className="sr-only">
              Valitse ilmoitukset: {trail.name}
            </legend>
            <label className="toggle-row">
              <span>
                <strong>Mukaan aamukoosteeseen</strong>
                <small>Päivittäinen tilanne, vaikka kunto ei muuttuisi.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={n.morning}
                onChange={(event) =>
                  onChange({ morning: event.target.checked })
                }
              />
            </label>
            <label className="toggle-row">
              <span>
                <strong>Uusi huoltotieto</strong>
                <small>Kun ladulle ilmoitetaan uusi huolto.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={n.maintenance}
                onChange={(event) =>
                  onChange({ maintenance: event.target.checked })
                }
              />
            </label>
            <label className="toggle-row">
              <span>
                <strong>Kunto muuttuu</strong>
                <small>Myös ladun avaaminen tai sulkeminen.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={n.condition}
                onChange={(event) =>
                  onChange({ condition: event.target.checked })
                }
              />
            </label>
          </fieldset>
        </div>
      </details>
    </article>
  );
}
