import { useEffect, useRef, useState } from 'react';
import { cityName, trails } from './catalogue';
import { matchesSearch } from './model';

interface Props {
  selectedIds: ReadonlySet<string>;
  onAdd: (id: string) => void;
  onClose: () => void;
}

export function TrailPicker({ selectedIds, onAdd, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('all');
  const [message, setMessage] = useState('');
  const results = trails.filter(
    (trail) =>
      (city === 'all' || trail.municipality === city) &&
      matchesSearch(trail, query),
  );

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current
      ?.querySelector<HTMLInputElement>('input[type="search"]')
      ?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="trail-picker"
      onClose={onClose}
      aria-labelledby="picker-title"
    >
      <div className="picker-header">
        <div>
          <p className="eyebrow">Löydä oma reittisi</p>
          <h2 id="picker-title">Lisää latuja</h2>
        </div>
        <button
          type="button"
          className="button button-quiet"
          onClick={() => dialog.current?.close()}
        >
          Valmis
        </button>
      </div>
      <div className="picker-filters">
        <label className="field-label" htmlFor="trail-search">
          Ladun nimi tai alue
        </label>
        <input
          id="trail-search"
          type="search"
          placeholder="Esim. Paloheinä tai Petikko"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
        <label className="field-label" htmlFor="trail-city">
          Kaupunki
        </label>
        <select
          id="trail-city"
          value={city}
          onChange={(event) => setCity(event.target.value)}
        >
          <option value="all">Helsinki ja Vantaa</option>
          <option value="helsinki">Helsinki</option>
          <option value="vantaa">Vantaa</option>
        </select>
        <p className="meta" role="status">
          {results.length === 1 ? '1 latu' : `${results.length} latua`}
          {message ? ` · ${message}` : ''}
        </p>
      </div>
      <ul className="picker-results">
        {results.map((trail) => {
          const added = selectedIds.has(trail.id);
          return (
            <li key={trail.id}>
              <div>
                <h3>{trail.name}</h3>
                <p className="meta">{cityName(trail.municipality)}</p>
              </div>
              <button
                type="button"
                className="button button-small"
                disabled={added}
                aria-label={`${added ? 'Lisätty' : 'Lisää'}: ${trail.name}`}
                onClick={() => {
                  onAdd(trail.id);
                  setMessage(`${trail.name} lisätty`);
                }}
              >
                {added ? 'Lisätty' : 'Lisää'}
              </button>
            </li>
          );
        })}
      </ul>
      {results.length === 0 && (
        <p className="picker-empty">
          Latuja ei löytynyt. Kokeile toista nimeä tai kaupunkia.
        </p>
      )}
      <p className="picker-footnote">
        Ladut: Helsingin kaupungin palvelukartta. Kuntotiedot haetaan
        seurattaville laduille.
      </p>
    </dialog>
  );
}
