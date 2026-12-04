import type { WeatherPoint } from './details';
import { weatherSymbol } from './details';

export function WeatherIcon({ point }: { point: WeatherPoint }) {
  const { icon, label } = weatherSymbol(point.code, point.isDay);
  const cloud = [
    'partly-cloudy',
    'cloud',
    'fog',
    'rain',
    'snow',
    'freezing-rain',
    'storm',
  ].includes(icon);
  return (
    <svg
      viewBox="0 0 32 32"
      role="img"
      aria-label={label}
      className={`weather-icon weather-icon-${icon}`}
    >
      <title>{label}</title>
      {(icon === 'sun' || icon === 'partly-cloudy') && (
        <g
          fill="#e6bd67"
          stroke="#c59c48"
          strokeWidth="1.3"
          strokeLinecap="round"
        >
          <circle cx={cloud ? 22 : 16} cy={cloud ? 10 : 16} r={cloud ? 5 : 6} />
          {!cloud && (
            <path d="M16 3v3m0 20v3M3 16h3m20 0h3M7 7l2 2m14 14 2 2M7 25l2-2M23 9l2-2" />
          )}
        </g>
      )}
      {icon === 'moon' && (
        <path
          d="M23 23A12 12 0 0 1 11 5a12 12 0 1 0 12 18Z"
          fill="#d4b674"
          stroke="#af8f4e"
          strokeWidth="1.2"
        />
      )}
      {cloud && (
        <path
          d="M8 20a5 5 0 0 1-1-10 7 7 0 0 1 13-1 6 6 0 0 1 3 11Z"
          fill="#d5e0e5"
          stroke="#7c949f"
          strokeWidth="1.3"
        />
      )}
      {(icon === 'rain' || icon === 'freezing-rain') && (
        <path
          d="m10 24-2 4m9-4-2 4m9-4-2 4"
          fill="none"
          stroke="#6e9bb8"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
      {icon === 'snow' && (
        <path
          d="M10 23v6m-2.6-4.5 5.2 3m0-3-5.2 3M23 23v6m-2.6-4.5 5.2 3m0-3-5.2 3"
          fill="none"
          stroke="#6e9bb8"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
      {icon === 'fog' && (
        <path
          d="M6 24h21M9 28h15"
          stroke="#7c949f"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {icon === 'storm' && (
        <path d="m17 20-5 6h4l-2 5 8-8h-5l2-3" fill="#e6bd67" />
      )}
      {icon === 'freezing-rain' && (
        <path
          d="M16 21v9m-3-6 6 4m0-4-6 4"
          stroke="#6e9bb8"
          strokeWidth="1.5"
        />
      )}
      {icon === 'unknown' && (
        <text
          x="16"
          y="23"
          textAnchor="middle"
          fill="currentColor"
          fontSize="22"
        >
          ?
        </text>
      )}
    </svg>
  );
}
