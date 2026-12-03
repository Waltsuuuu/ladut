import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { fetchTrailMap } from './maps';
import type { TrailMapData } from './maps';
import type { Trail } from './model';

export function TrailMap({ trail }: { trail: Trail }) {
  const container = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<TrailMapData | null>(null);
  const [error, setError] = useState('');
  const [tileError, setTileError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    setError('');
    setData(null);
    void fetchTrailMap(trail.id, controller.signal)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            'Karttatietoja ei juuri nyt saada. Tarkista yhteys ja yritä uudelleen.',
          );
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [trail.id, retry]);

  useEffect(() => {
    if (!data || !container.current) return;
    const map = L.map(container.current, {
      scrollWheelZoom: false,
      attributionControl: true,
      zoomControl: false,
    });
    map.attributionControl.setPrefix(false);
    L.control
      .zoom({ zoomInTitle: 'Lähennä', zoomOutTitle: 'Loitonna' })
      .addTo(map);
    const tiles = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        maxZoom: 19,
      },
    );
    let cancelled = false;
    setTileError(false);
    tiles.on('tileerror', () => {
      if (!cancelled) setTileError(true);
    });
    tiles.addTo(map);
    if (data.lines.length) {
      // A contrasting outline keeps the route visible on roads and park paths.
      L.polyline(data.lines, {
        color: '#fff',
        weight: 8,
        opacity: 0.95,
        interactive: false,
      }).addTo(map);
      const route = L.polyline(data.lines, {
        color: '#176d50',
        weight: 5,
        opacity: 1,
        interactive: false,
      }).addTo(map);
      map.fitBounds(route.getBounds(), { padding: [24, 24], maxZoom: 16 });
    } else {
      L.circleMarker(data.location, {
        radius: 8,
        color: '#fff',
        weight: 3,
        fillColor: '#176d50',
        fillOpacity: 1,
      }).addTo(map);
      map.setView(data.location, 15);
    }
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      cancelled = true;
      observer.disconnect();
      map.remove();
    };
  }, [data]);

  return (
    <section className="trail-map-panel" aria-label={`Kartta: ${trail.name}`}>
      <h3>{trail.name}</h3>
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            className="button"
            type="button"
            onClick={() => setRetry((value) => value + 1)}
          >
            Yritä uudelleen
          </button>
        </div>
      ) : !data ? (
        <p className="meta" role="status">
          Haetaan karttaa…
        </p>
      ) : (
        <>
          <div
            ref={container}
            className="trail-map-canvas"
            role="region"
            aria-label="Ladun kartta. Lähennä ja loitonna kartan painikkeilla."
          />
          <p className="meta">
            {data.lines.length
              ? 'Viiva näyttää ladun reitin. Kuntotieto koskee latua kokonaisuutena.'
              : data.routeUnavailable
                ? 'Reittiä ei saatu ladattua. Näytetään vain ladun sijainti.'
                : 'Reittiviivaa ei ole saatavilla. Näytetään ladun sijainti.'}
          </p>
          {tileError && (
            <p className="report-warning-text" role="status">
              Taustakartan lataus ei onnistunut kokonaan.
            </p>
          )}
          <p className="map-sources">
            Sijainti:{' '}
            <a
              href={`https://servicemap.hel.fi/fi/unit/${trail.id}`}
              target="_blank"
              rel="noreferrer"
            >
              Palvelukartta
            </a>
            {data.lines.length > 0 && (
              <>
                {' '}
                · Reitti:{' '}
                <a
                  href="https://www.lipas.fi/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Jyväskylän yliopisto, LIPAS
                </a>
              </>
            )}
            {' · '}
            <a
              href="https://creativecommons.org/licenses/by/4.0/deed.fi"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 4.0
            </a>
          </p>
        </>
      )}
    </section>
  );
}
