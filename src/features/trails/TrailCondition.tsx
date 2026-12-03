import { formatReportAge, formatReportTime, reportAge } from './reports';
import type { TrailReport } from './reports';

interface Props {
  trailId: string;
  report: TrailReport | undefined;
  loading: boolean;
  hasSnapshot: boolean;
  refreshFailed: boolean;
}

export function TrailCondition({
  trailId,
  report,
  loading,
  hasSnapshot,
  refreshFailed,
}: Props) {
  const condition = report?.condition;
  const age = condition ? reportAge(condition) : null;
  const neutral = age !== 'current' || refreshFailed;
  return (
    <div className="trail-condition">
      {condition ? (
        <>
          {age === 'old' && (
            <div className="stale-report">
              <strong>
                Vanha raportti · {formatReportAge(condition.reportedAt)}
              </strong>
              <p>Kunto voi olla muuttunut.</p>
            </div>
          )}
          <p className="condition-heading">
            <span
              className={`condition-badge condition-${neutral ? 'unknown' : condition.quality}`}
            >
              {condition.label}
            </span>
            {age === 'future' && (
              <span className="report-warning">
                Tarkista raportin ajankohta
              </span>
            )}
          </p>
          <p className="report-time">
            Raportti:{' '}
            <time dateTime={condition.reportedAt}>
              {formatReportTime(condition.reportedAt)}
            </time>
          </p>
        </>
      ) : (
        <p className="condition-unavailable">
          {loading && !hasSnapshot
            ? 'Haetaan kuntotietoja…'
            : !hasSnapshot
              ? 'Kuntotietoja ei juuri nyt saada'
              : 'Lähteessä ei ole kuntoraporttia tälle ladulle'}
        </p>
      )}
      {report?.maintenance && (
        <p className="maintenance-report">
          {report.maintenance.value === 'maintenance_finished'
            ? 'Huollettu'
            : report.maintenance.label}
          :{' '}
          <time dateTime={report.maintenance.reportedAt}>
            {formatReportTime(report.maintenance.reportedAt)}
          </time>
        </p>
      )}
      {report?.notice && (
        <details className="source-notice">
          <summary>
            Lähteen huomautus
            {reportAge(report.notice) !== 'current' ? ' (vanha)' : ''}
          </summary>
          <p>{report.notice.text}</p>
          <p className="report-time">
            <time dateTime={report.notice.reportedAt}>
              {formatReportTime(report.notice.reportedAt)}
            </time>
          </p>
        </details>
      )}
      <a
        className="source-link"
        href={`https://servicemap.hel.fi/fi/unit/${trailId}`}
        target="_blank"
        rel="noreferrer"
      >
        Palvelukartta
        <span className="sr-only"> (avautuu uuteen välilehteen)</span>
      </a>
    </div>
  );
}
