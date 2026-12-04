export interface WeatherPoint {
  time: string;
  temperature: number | null;
  code: number | null;
  isDay: boolean | null;
}

export interface TrailInfo {
  classic: boolean | null;
  skating: boolean | null;
  lengthKm: number | null;
  litLengthKm: number | null;
  sourceUpdatedAt: string | null;
  lipasId: number;
}

export interface SourceSnapshot<T> {
  fetchedAt: string;
  isFallback: boolean;
  data: T;
}

export interface TrailDetailsData {
  id: string;
  info: SourceSnapshot<TrailInfo> | null;
  weather: SourceSnapshot<{
    current: WeatherPoint;
    hours: WeatherPoint[];
  }> | null;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Virheellinen lisätieto.');
  return value as Record<string, unknown>;
}

function timestamp(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  )
    throw new Error('Virheellinen lisätiedon aika.');
  return value;
}

function numberOrNull(value: unknown, min: number, max: number): number | null {
  if (value === null) return null;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  )
    throw new Error('Virheellinen lisätiedon arvo.');
  return value;
}

function booleanOrNull(value: unknown): boolean | null {
  if (value === null || typeof value === 'boolean') return value;
  throw new Error('Virheellinen lisätiedon arvo.');
}

function snapshot<T>(
  value: unknown,
  parse: (data: unknown) => T,
): SourceSnapshot<T> | null {
  if (value === null) return null;
  const source = object(value);
  if (typeof source.isFallback !== 'boolean')
    throw new Error('Virheellinen välimuistitieto.');
  return {
    fetchedAt: timestamp(source.fetchedAt),
    isFallback: source.isFallback,
    data: parse(source.data),
  };
}

function weatherPoint(value: unknown): WeatherPoint {
  const point = object(value);
  const code = numberOrNull(point.code, 0, 99);
  if (code !== null && !Number.isInteger(code))
    throw new Error('Virheellinen sääsymboli.');
  return {
    time: timestamp(point.time),
    temperature: numberOrNull(point.temperature, -100, 70),
    code,
    isDay: booleanOrNull(point.isDay),
  };
}

export function parseTrailDetails(
  value: unknown,
  id: string,
): TrailDetailsData {
  const data = object(value);
  if (data.id !== id) throw new Error('Väärän ladun lisätiedot.');
  return {
    id,
    info: snapshot(data.info, (value) => {
      const info = object(value);
      if (!Number.isInteger(info.lipasId) || Number(info.lipasId) <= 0)
        throw new Error('Virheellinen LIPAS-tunnus.');
      const lengthKm = numberOrNull(info.lengthKm, 0.001, 1000);
      const litLengthKm = numberOrNull(info.litLengthKm, 0, 1000);
      if (lengthKm !== null && litLengthKm !== null && litLengthKm > lengthKm)
        throw new Error('Ristiriitainen valaistustieto.');
      return {
        classic: booleanOrNull(info.classic),
        skating: booleanOrNull(info.skating),
        lengthKm,
        litLengthKm,
        sourceUpdatedAt:
          info.sourceUpdatedAt === null
            ? null
            : timestamp(info.sourceUpdatedAt),
        lipasId: info.lipasId as number,
      };
    }),
    weather: snapshot(data.weather, (value) => {
      const weather = object(value);
      if (
        !Array.isArray(weather.hours) ||
        weather.hours.length < 12 ||
        weather.hours.length > 72
      )
        throw new Error('Virheellinen sääennuste.');
      const hours = weather.hours.map(weatherPoint);
      for (let i = 1; i < hours.length; i++) {
        if (
          Date.parse(hours[i].time) - Date.parse(hours[i - 1].time) !==
          3_600_000
        )
          throw new Error('Virheellinen sääennusteen järjestys.');
      }
      return { current: weatherPoint(weather.current), hours };
    }),
  };
}

export type WeatherSymbol =
  | 'sun'
  | 'moon'
  | 'partly-cloudy'
  | 'cloud'
  | 'fog'
  | 'rain'
  | 'snow'
  | 'freezing-rain'
  | 'storm'
  | 'unknown';

export function weatherSymbol(
  code: number | null,
  isDay: boolean | null,
): { icon: WeatherSymbol; label: string } {
  if (code === 0 || code === 1)
    return {
      icon: isDay === null ? 'partly-cloudy' : isDay ? 'sun' : 'moon',
      label: code === 0 ? 'Selkeää' : 'Melko selkeää',
    };
  if (code === 2) return { icon: 'partly-cloudy', label: 'Puolipilvistä' };
  if (code === 3) return { icon: 'cloud', label: 'Pilvistä' };
  if (code === 45 || code === 48) return { icon: 'fog', label: 'Sumua' };
  if ([56, 57, 66, 67].includes(code ?? -1))
    return { icon: 'freezing-rain', label: 'Jäätävää sadetta' };
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code ?? -1))
    return { icon: 'rain', label: 'Vesisadetta' };
  if ([71, 73, 75, 77, 85, 86].includes(code ?? -1))
    return { icon: 'snow', label: 'Lumisadetta' };
  if ([95, 96, 97, 99].includes(code ?? -1))
    return { icon: 'storm', label: 'Ukkosta' };
  return { icon: 'unknown', label: 'Säätieto puuttuu' };
}

export function temperatureLabel(value: number | null): string {
  if (value === null) return '–';
  const rounded = Math.round(value);
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded)}°`;
}

const hourFormatter = new Intl.DateTimeFormat('fi-FI', {
  timeZone: 'Europe/Helsinki',
  hour: '2-digit',
  hourCycle: 'h23',
});
export function weatherHour(time: string): string {
  return hourFormatter.format(new Date(time));
}

/** Select elapsed two-hour steps; format UTC instants in Helsinki even over DST. */
export function forecastSlots(
  hours: WeatherPoint[],
  now: number,
): WeatherPoint[] {
  const first = hours.find(
    (point) =>
      Date.parse(point.time) > now && Number(weatherHour(point.time)) % 2 === 0,
  );
  if (!first) return [];
  const start = Date.parse(first.time);
  return hours
    .filter((point) => {
      const offset = Date.parse(point.time) - start;
      return offset >= 0 && offset % 7_200_000 === 0;
    })
    .slice(0, 4);
}

export function weatherIsOld(
  weather: NonNullable<TrailDetailsData['weather']>,
  now: number,
): boolean {
  const fetchedAge = now - Date.parse(weather.fetchedAt);
  const currentAge = now - Date.parse(weather.data.current.time);
  return (
    weather.isFallback ||
    fetchedAge > 1_800_000 ||
    fetchedAge < -300_000 ||
    currentAge > 3_600_000 ||
    currentAge < -300_000
  );
}

export function skiStyles(info: TrailInfo): string | null {
  const available = [
    info.classic === true ? 'Perinteinen' : null,
    info.skating === true ? 'Vapaa' : null,
  ].filter(Boolean);
  return available.length ? available.join(' · ') : null;
}

const kilometres = new Intl.NumberFormat('fi-FI', { maximumFractionDigits: 2 });
export function lengthLabel(value: number): string {
  return `${kilometres.format(value)} km`;
}

export function lightingLabel(info: TrailInfo): string | null {
  if (info.litLengthKm === null) return null;
  if (info.litLengthKm === 0) return 'Ei valaistusta';
  if (info.lengthKm !== null && info.litLengthKm === info.lengthKm)
    return 'Valaistu';
  return `Valaistu ${lengthLabel(info.litLengthKm)}${info.lengthKm !== null ? ` / ${lengthLabel(info.lengthKm)}` : ''}`;
}

export function trailFacts(
  info: TrailInfo | null,
): { icon: 'ski' | 'light' | 'length'; label: string }[] {
  if (!info) return [];
  const facts: { icon: 'ski' | 'light' | 'length'; label: string | null }[] = [
    { icon: 'ski', label: skiStyles(info) },
    { icon: 'light', label: lightingLabel(info) },
    {
      icon: 'length',
      label: info.lengthKm === null ? null : lengthLabel(info.lengthKm),
    },
  ];
  return facts.filter(
    (fact): fact is { icon: 'ski' | 'light' | 'length'; label: string } =>
      fact.label !== null,
  );
}
