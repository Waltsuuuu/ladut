import { useState } from 'react';
import { Dialog } from '../../app/Dialog';
import { Icon } from '../../app/Icon';
import { cityName, trailById } from './catalogue';
import { orderLabels } from './ordering';
import type { FavouriteView, TrailOrder } from './ordering';
import type { SavedTrail } from './model';

interface Props {
  view: FavouriteView;
  trails: SavedTrail[];
  onChange: (view: FavouriteView) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onClose: () => void;
}

export function FavouriteControls({
  view,
  trails,
  onChange,
  onMove,
  onClose,
}: Props) {
  const [message, setMessage] = useState('');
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
        <label className="field-label" htmlFor="favourite-city">
          Kaupunki
        </label>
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
        <p className="meta">
          Näyttövalinnat säilyvät tässä selaimessa. Suodatus ei muuta omia
          latuja tai ilmoitusvalintoja.
        </p>
        {view.order === 'nearest' && (
          <p className="meta">
            Sijaintisi pysyy tällä sivulla eikä sitä tallenneta tai lähetetä
            Ladut-palveluun. Etäisyys on linnuntietä ladun luettelopisteeseen,
            ei ajomatka. Sijainti vanhenee 10 minuutissa.
          </p>
        )}
        <button
          type="button"
          className="button button-quiet"
          onClick={() => onChange({ order: 'manual', city: 'all' })}
        >
          Palauta oletusnäkymä
        </button>
      </div>
      {view.order === 'manual' && (
        <section
          className="settings-section"
          aria-labelledby="manual-order-heading"
        >
          <h3 id="manual-order-heading">Oma järjestys</h3>
          <p className="meta">
            Siirrä kaikkia omia latuja nuolilla. Järjestys tallentuu tilillesi
            ja säilyy, kun vaihdat järjestystapaa.
          </p>
          <ol className="manual-trail-order">
            {trails.map((saved, index) => {
              const name = trailById.get(saved.trailId)?.name ?? 'Latu';
              return (
                <li key={saved.trailId}>
                  <span>{name}</span>
                  <div>
                    {([-1, 1] as const).map((direction) => (
                      <button
                        key={direction}
                        type="button"
                        className={`button icon-button button-quiet ${direction === -1 ? 'move-up' : ''}`}
                        disabled={
                          direction === -1
                            ? index === 0
                            : index === trails.length - 1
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
