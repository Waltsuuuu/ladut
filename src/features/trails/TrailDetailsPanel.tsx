import { useEffect, useState } from 'react';
import { Icon } from '../../app/Icon';
import { formatReportTime } from './reports';
import {
  forecastSlots,
  trailFacts,
  temperatureLabel,
  weatherHour,
  weatherIsOld,
  weatherSymbol,
} from './details';
import type { WeatherPoint } from './details';
import { useTrailDetails } from './useTrailDetails';
import { WeatherIcon } from './WeatherIcon';

function hasWeather(point: WeatherPoint): boolean {
  return (
    point.temperature !== null ||
    weatherSymbol(point.code, point.isDay).icon !== 'unknown'
  );
}

function WeatherSlot({
  point,
  current = false,
  now,
}: {
  point: WeatherPoint;
  current?: boolean;
  now: number;
}) {
  const date = new Intl.DateTimeFormat('fi-FI', {
    timeZone: 'Europe/Helsinki',
    day: 'numeric',
    month: 'numeric',
  });
  const tomorrow =
    date.format(new Date(point.time)) !== date.format(new Date(now));
  return (
    <div className="weather-hour">
      <time dateTime={point.time} title={formatReportTime(point.time)}>
        {current ? 'Nyt' : weatherHour(point.time)}
        {!current && tomorrow && <small>huomenna</small>}
      </time>
      {weatherSymbol(point.code, point.isDay).icon !== 'unknown' && (
        <WeatherIcon point={point} />
      )}
      {point.temperature !== null && (
        <b aria-label={`${temperatureLabel(point.temperature)} celsiusastetta`}>
          {temperatureLabel(point.temperature)}
        </b>
      )}
    </div>
  );
}

export function TrailDetailsPanel({ id }: { id: string }) {
  const { data, error, loading, retry } = useTrailDetails(id);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const weather = data?.weather;
  const info = data?.info;
  const facts = trailFacts(info?.data ?? null);
  const oldWeather = weather ? weatherIsOld(weather, now) || error : false;
  const tooOld = weather
    ? now - Date.parse(weather.fetchedAt) > 3_600_000 ||
      now - Date.parse(weather.data.current.time) > 3_600_000 ||
      Date.parse(weather.data.current.time) - now > 300_000
    : true;
  const slots = weather
    ? forecastSlots(weather.data.hours, now).filter(hasWeather)
    : [];
  const showWeather =
    weather &&
    !tooOld &&
    (hasWeather(weather.data.current) || slots.length > 0);
  return (
    <section
      className="trail-expansion"
      aria-label="Sää ja ladun tiedot"
      aria-busy={loading}
    >
      {loading && !data ? (
        <p className="meta" role="status">
          Haetaan säätä ja latutietoja…
        </p>
      ) : (
        <>
          {showWeather && (
            <>
              <div className="weather-label">
                <h3>Sää lähitunteina</h3>
                <span>
                  °C ·{' '}
                  <a
                    href="https://open-meteo.com/"
                    target="_blank"
                    rel="noreferrer"
                    title={`Sääarvio ${formatReportTime(weather.data.current.time)} · Haettu ${formatReportTime(weather.fetchedAt)}`}
                  >
                    Open-Meteo
                  </a>
                </span>
              </div>
              {oldWeather && (
                <p className="report-warning-text">
                  Sääpäivitys ei ole ajantasainen.
                </p>
              )}
              <div
                className="weather-strip"
                aria-label="Nykyhetken sääarvio ja ennuste kahden tunnin välein"
              >
                {hasWeather(weather.data.current) && (
                  <WeatherSlot point={weather.data.current} current now={now} />
                )}
                {slots.map((point) => (
                  <WeatherSlot key={point.time} point={point} now={now} />
                ))}
              </div>
            </>
          )}
          {facts.length > 0 && (
            <>
              {info && (info.isFallback || error) && (
                <p className="report-warning-text">
                  Latutiedot ovat aiemmin haetusta kopiosta.
                </p>
              )}
              <div className="trail-facts">
                {facts.map((fact) => (
                  <p className="trail-fact" key={fact.icon}>
                    <Icon name={fact.icon} />
                    <span>{fact.label}</span>
                  </p>
                ))}
              </div>
            </>
          )}
          {(showWeather || facts.length > 0) && (
            <p className="detail-source">
              {info && facts.length > 0 && (
                <>
                  <a
                    href={`https://www.lipas.fi/liikuntapaikat/${info.data.lipasId}`}
                    target="_blank"
                    rel="noreferrer"
                    title={
                      info.data.sourceUpdatedAt
                        ? `Lähde päivitetty ${formatReportTime(info.data.sourceUpdatedAt)}`
                        : `Haettu ${formatReportTime(info.fetchedAt)}`
                    }
                  >
                    LIPAS
                  </a>{' '}
                  ·{' '}
                </>
              )}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY 4.0
              </a>
              <span> · Tiedot muotoiltu</span>
            </p>
          )}
          {(error || (!showWeather && facts.length === 0)) && (
            <button
              type="button"
              className="button button-quiet detail-retry"
              onClick={retry}
              disabled={loading}
            >
              {loading ? 'Päivitetään…' : 'Päivitä lisätiedot'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
