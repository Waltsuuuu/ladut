export type Quality = 'good' | 'satisfactory' | 'unusable' | 'unknown';

export interface ReportTime {
  reportedAt: string;
  expiresAt: string | null;
}

export interface ConditionReport extends ReportTime {
  label: string;
  value: string;
  quality: Quality;
}

export interface TrailReport {
  id: string;
  condition: ConditionReport | null;
  maintenance: ConditionReport | null;
  notice: (ReportTime & { text: string }) | null;
}

export interface ReportsSnapshot {
  fetchedAt: string;
  servedAt: string;
  isFallback: boolean;
  reports: TrailReport[];
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid API object');
  return value as Record<string, unknown>;
}

function text(value: unknown, maximum: number): string {
  if (typeof value !== 'string' || value.length > maximum)
    throw new Error('Invalid API string');
  return value;
}

function timestamp(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  )
    throw new Error('Invalid API timestamp');
  return value;
}

function reportTime(value: Record<string, unknown>): ReportTime {
  return {
    reportedAt: timestamp(value.reportedAt),
    expiresAt: value.expiresAt === null ? null : timestamp(value.expiresAt),
  };
}

function condition(value: unknown): ConditionReport | null {
  if (value === null) return null;
  const item = record(value);
  if (
    !['good', 'satisfactory', 'unusable', 'unknown'].includes(
      String(item.quality),
    )
  )
    throw new Error('Invalid API quality');
  return {
    ...reportTime(item),
    label: text(item.label, 200),
    value: text(item.value, 200),
    quality: item.quality as Quality,
  };
}

export function parseReports(value: unknown): ReportsSnapshot {
  const data = record(value);
  if (typeof data.isFallback !== 'boolean' || !Array.isArray(data.reports))
    throw new Error('Invalid API snapshot');
  const ids = new Set<string>();
  const reports = data.reports.map((raw): TrailReport => {
    const item = record(raw);
    const id = text(item.id, 20);
    if (!/^\d+$/.test(id) || ids.has(id))
      throw new Error('Invalid or duplicate report ID');
    ids.add(id);
    const notice = item.notice === null ? null : record(item.notice);
    return {
      id,
      condition: condition(item.condition),
      maintenance: condition(item.maintenance),
      notice: notice
        ? { ...reportTime(notice), text: text(notice.text, 2000) }
        : null,
    };
  });
  return {
    fetchedAt: timestamp(data.fetchedAt),
    servedAt: timestamp(data.servedAt),
    isFallback: data.isFallback,
    reports,
  };
}

// A product freshness warning, not a prediction of the physical trail condition.
export function reportAge(
  report: ReportTime,
  now = Date.now(),
): 'current' | 'old' | 'future' {
  const age = now - Date.parse(report.reportedAt);
  if (age < -5 * 60_000) return 'future';
  if (
    age > 48 * 60 * 60_000 ||
    (report.expiresAt !== null && Date.parse(report.expiresAt) <= now)
  )
    return 'old';
  return 'current';
}

export function formatReportTime(value: string): string {
  return new Intl.DateTimeFormat('fi-FI', {
    timeZone: 'Europe/Helsinki',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatReportAge(value: string, now = Date.now()): string {
  const elapsed = now - Date.parse(value);
  if (elapsed < -5 * 60_000) return 'Ajankohta tulevaisuudessa';
  const hours = Math.max(0, Math.floor(elapsed / 3_600_000));
  if (hours >= 24) return `${Math.floor(hours / 24)} vrk vanha`;
  return hours > 0 ? `${hours} h vanha` : 'Alle 1 h vanha';
}

export function formatMaintenanceAge(value: string, now = Date.now()): string {
  const elapsed = now - Date.parse(value);
  if (elapsed < -5 * 60_000) return 'Ajankohta tulevaisuudessa';
  const minutes = Math.max(0, Math.floor(elapsed / 60_000));
  if (minutes === 0) return 'alle minuutti sitten';
  const relative = new Intl.RelativeTimeFormat('fi-FI', { numeric: 'always' });
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  return relative.format(-Math.floor(hours / 24), 'day');
}
