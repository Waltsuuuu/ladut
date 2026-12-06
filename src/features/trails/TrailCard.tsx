import { lazy, Suspense, useState } from 'react';
import { Dialog } from '../../app/Dialog';
import { Icon } from '../../app/Icon';
import { cityName } from './catalogue';
import type { SavedTrail, Trail, TrailNotifications } from './model';
import { TrailCondition } from './TrailCondition';
import type { TrailReport } from './reports';
import { TrailDetailsPanel } from './TrailDetailsPanel';
import { useCardTap } from './useCardTap';

const TrailMap = lazy(() =>
  import('./TrailMap').then((module) => ({ default: module.TrailMap })),
);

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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const tap = useCardTap(() => setExpanded((value) => !value));
  const n = saved.notifications;
  return (
    <article
      className="trail-card trail-card-expandable"
      aria-labelledby={`trail-${trail.id}`}
      ref={tap.ref}
      onClick={tap.onClick}
      data-expanded={expanded}
    >
      <div className="trail-card-header">
        <p className="eyebrow">
          <Icon name="pin" />
          {cityName(trail.municipality)}
        </p>
        <button
          type="button"
          className="button icon-button button-quiet"
          onClick={() => setSettingsOpen(true)}
          aria-label={`Ladun asetukset: ${trail.name}`}
        >
          <Icon name="settings" />
        </button>
      </div>
      <h2 id={`trail-${trail.id}`}>
        <button
          type="button"
          className="trail-card-toggle"
          data-trail-toggle
          aria-expanded={expanded}
          aria-controls={`trail-details-${trail.id}`}
        >
          {trail.name}
          <span className="sr-only"> · Sää ja ladun tiedot</span>
        </button>
      </h2>
      <TrailCondition
        onMap={() => setMapOpen(true)}
        report={report}
        loading={loading}
        hasSnapshot={hasSnapshot}
        refreshFailed={refreshFailed}
        expansionIndicator={
          <span className="expand-chevron" aria-hidden="true">
            <Icon name="chevron" />
          </span>
        }
        expansion={
          <div id={`trail-details-${trail.id}`} hidden={!expanded}>
            {expanded && <TrailDetailsPanel id={trail.id} />}
          </div>
        }
      />
      {mapOpen && (
        <Dialog
          title="Kartta"
          closeLabel="Sulje kartta"
          onClose={() => setMapOpen(false)}
        >
          <Suspense
            fallback={
              <p className="meta" role="status">
                Avataan karttaa…
              </p>
            }
          >
            <TrailMap trail={trail} />
          </Suspense>
        </Dialog>
      )}
      {settingsOpen && (
        <Dialog title="Ladun asetukset" onClose={() => setSettingsOpen(false)}>
          <p className="settings-trail-name">{trail.name}</p>
          <section
            className="settings-section"
            aria-labelledby={`notifications-${trail.id}`}
          >
            <h3 id={`notifications-${trail.id}`}>Ilmoitukset</h3>
            <label className="toggle-row master-toggle">
              <span>Ilmoitukset käytössä</span>
              <input
                type="checkbox"
                role="switch"
                checked={n.enabled}
                onChange={(event) =>
                  onChange({ enabled: event.target.checked })
                }
              />
            </label>
            <fieldset disabled={!n.enabled}>
              <legend className="sr-only">Ilmoitusasetukset</legend>
              <label className="toggle-row">
                <span>Mukaan päivän latutilanteeseen</span>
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
                <span>Uusi huoltotieto</span>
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
                <span>Kunto muuttuu</span>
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
            <p className="meta">
              Muutosilmoitukset noudattavat asetusten hiljaista aikaa.
            </p>
          </section>
          <button
            type="button"
            className="button button-danger"
            onClick={onRemove}
          >
            Poista latu
          </button>
        </Dialog>
      )}
    </article>
  );
}
