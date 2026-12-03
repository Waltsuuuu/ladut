export interface MorningSummary {
  date: string;
  createdAt: string;
  isFallback: boolean;
  unavailable: boolean;
  rows: { trailId: string; name: string; condition: string; detail: string }[];
}

export function parseMorningSummary(value: unknown): MorningSummary | null {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== 'object')
    throw new Error('Virheellinen aamukooste.');
  const data = value as Record<string, unknown>;
  if (
    typeof data.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
    typeof data.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(data.createdAt)) ||
    typeof data.isFallback !== 'boolean' ||
    typeof data.unavailable !== 'boolean' ||
    !Array.isArray(data.rows) ||
    data.rows.length > 200
  )
    throw new Error('Virheellinen aamukooste.');
  const rows = data.rows.map((row: unknown) => {
    if (!row || typeof row !== 'object')
      throw new Error('Virheellinen aamukoosteen latu.');
    const item = row as Record<string, unknown>;
    if (
      typeof item.trailId !== 'string' ||
      !/^\d{1,12}$/.test(item.trailId) ||
      typeof item.name !== 'string' ||
      item.name.length > 300 ||
      typeof item.condition !== 'string' ||
      item.condition.length > 300 ||
      typeof item.detail !== 'string' ||
      item.detail.length > 1500
    )
      throw new Error('Virheellinen aamukoosteen latu.');
    return {
      trailId: item.trailId,
      name: item.name,
      condition: item.condition,
      detail: item.detail,
    };
  });
  if (new Set(rows.map((row) => row.trailId)).size !== rows.length)
    throw new Error('Virheellinen aamukooste.');
  return {
    date: data.date,
    createdAt: data.createdAt,
    isFallback: data.isFallback,
    unavailable: data.unavailable,
    rows,
  };
}
