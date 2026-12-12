import { useState } from 'react';
import type { ReactNode } from 'react';
import { Dialog } from '../../app/Dialog';
import { Icon } from '../../app/Icon';
import { cityName, trailById } from './catalogue';
import { orderLabels } from './ordering';
import type { FavouriteView, TrailOrder } from './ordering';
import type { SavedTrail } from './model';
import { useTrailReorder } from './useTrailReorder';

interface Props {
  view: FavouriteView;
  trails: SavedTrail[];
  onChange: (view: FavouriteView) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onReorder: (trails: SavedTrail[]) => void;
  locationDetails: ReactNode;
  onClose: () => void;
}

export function FavouriteControls({
  view,
  trails,
  onChange,
  onMove,
  onReorder,
  onClose,
  locationDetails,
}: Props) {
  const [message, setMessage] = useState('');
  const reorder = useTrailReorder(trails, (ordered) => {
    onReorder(ordered);
    setMessage('Järjestys muutettu.');
  });
  return (
    <Dialog
      title="Omien latujen näkymä"
      closeLabel="Sulje näkymävalinnat"
      onClose={onClose}
    >
      <div className="favourite-fields">
        <label className="field-label" htmlFor="favourite-order">
          Järjestys
        </label>
        <div className="favourite-select">
          <select
            id="favourite-order"
            value={view.order}
            onChange={(event) =>
              onChange({ ...view, order: event.target.value as TrailOrder })
            }
          >
            {Object.entries(orderLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Icon name="chevron" />
        </div>
        <label className="field-label" htmlFor="favourite-city">
          Kaupunki
        </label>
        <div className="favourite-select">
          <select
            id="favourite-city"
            value={view.city}
            onChange={(event) =>
              onChange({
                ...view,
                city: event.target.value as FavouriteView['city'],
              })
            }
          >
            <option value="all">Kaikki kaupungit</option>
            {(['helsinki', 'vantaa', 'espoo'] as const).map((city) => (
              <option key={city} value={city}>
                {cityName(city)}
              </option>
            ))}
          </select>
          <Icon name="chevron" />
        </div>
        {view.order === 'nearest' && (
          <>
            <p className="meta">
              Etäisyys linnuntietä. Sijaintia ei tallenneta.
            </p>
            {locationDetails}
          </>
        )}
        {(view.order !== 'manual' || view.city !== 'all') && (
          <button
            type="button"
            className="button button-quiet"
            onClick={() => onChange({ order: 'manual', city: 'all' })}
          >
            Nollaa
          </button>
        )}
      </div>
      {view.order === 'manual' && (
        <section aria-label="Oma järjestys">
          <ol
            className="manual-trail-order"
            ref={reorder.list}
            {...reorder.events}
          >
            {reorder.ordered.map((saved, index) => {
              const name = trailById.get(saved.trailId)?.name ?? 'Latu';
              return (
                <li
                  key={saved.trailId}
                  data-trail-id={saved.trailId}
                  data-dragging={reorder.dragging === saved.trailId}
                >
                  <span
                    className="trail-drag-grip"
                    aria-hidden="true"
                    {...reorder.grip(saved.trailId)}
                  >
                    <Icon name="grip" />
                  </span>
                  <span>{name}</span>
                  <div>
                    {([-1, 1] as const).map((direction) => (
                      <button
                        key={direction}
                        type="button"
                        className={`button icon-button button-quiet ${direction === -1 ? 'move-up' : ''}`}
                        disabled={
                          Boolean(reorder.dragging) ||
                          (direction === -1
                            ? index === 0
                            : index === trails.length - 1)
                        }
                        aria-label={`Siirrä ${name} ${direction === -1 ? 'ylemmäs' : 'alemmas'}`}
                        onClick={() => {
                          onMove(saved.trailId, direction);
                          setMessage(
                            `${name} siirretty paikalle ${index + direction + 1}.`,
                          );
                        }}
                      >
                        <Icon name="chevron" />
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="sr-only" role="status">
            {message}
          </p>
        </section>
      )}
    </Dialog>
  );
}
