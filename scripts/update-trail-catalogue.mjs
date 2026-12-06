import { writeFile } from 'node:fs/promises';

const source =
  'https://api.hel.fi/servicemap/v2/unit/?service=191&municipality=helsinki,vantaa,espoo&page_size=1000';
const response = await fetch(source, { signal: AbortSignal.timeout(25_000) });
if (!response.ok)
  throw new Error(`Catalogue request failed: ${response.status}`);
const data = await response.json();
if (
  !Array.isArray(data.results) ||
  data.next ||
  data.count !== data.results.length ||
  !data.results.length
) {
  throw new Error(
    'Empty or incomplete catalogue; existing file left unchanged',
  );
}
const ids = new Set();
const trails = data.results
  .map((unit) => {
    if (
      !Number.isSafeInteger(unit.id) ||
      unit.id <= 0 ||
      !unit.name?.fi?.trim() ||
      !['helsinki', 'vantaa', 'espoo'].includes(unit.municipality) ||
      ids.has(unit.id)
    ) {
      throw new Error(
        'Invalid or duplicate trail; existing file left unchanged',
      );
    }
    ids.add(unit.id);
    return {
      id: String(unit.id),
      name: unit.name.fi,
      municipality: unit.municipality,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'fi'));

const retrievedOn = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Helsinki',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());
await writeFile(
  new URL('../src/features/trails/data/catalogue.json', import.meta.url),
  `${JSON.stringify({ retrievedOn, source, trails }, null, 2)}\n`,
);
// Store public trail points with the catalogue, avoiding per-favourite requests.
const locations = Object.fromEntries(
  data.results.map((unit) => {
    const coordinates =
      unit.location?.type === 'Point' ? unit.location.coordinates : null;
    const [lon, lat] = Array.isArray(coordinates) ? coordinates : [];
    const valid =
      Number.isFinite(lat) &&
      lat >= 59 &&
      lat <= 71 &&
      Number.isFinite(lon) &&
      lon >= 19 &&
      lon <= 33;
    return [String(unit.id), valid ? [lat, lon] : null];
  }),
);
await writeFile(
  new URL('../src/features/trails/data/locations.json', import.meta.url),
  `${JSON.stringify({ retrievedOn, source, locations }, null, 2)}\n`,
);
console.log(
  `Saved ${trails.length} trails. Review the catalogue diff before committing.`,
);
