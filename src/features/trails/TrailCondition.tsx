import { formatReportTime, reportAge } from './reports';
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
          <p className="condition-heading">
            <span
              className={`condition-badge condition-${neutral ? 'unknown' : condition.quality}`}
            >
              {condition.label}
            </span>
            {age === 'old' && (
              <span className="report-warning">Vanha kuntotieto</span>
            )}
            {age === 'future' && (
              <span className="report-warning">
                Tarkista raportin ajankohta
              </span>
            )}
          </p>
          <p className="report-time">
            {neutral ? 'Viimeksi ilmoitettu' : 'Kuntotieto päivitetty'}:{' '}
            <time dateTime={condition.reportedAt}>
              {formatReportTime(condition.reportedAt)}
            </time>
          </p>
          {age === 'old' && (
            <p className="report-warning-text">
              Raportti on yli 48 tuntia vanha tai sen voimassaolo on päättynyt.
              Nykyinen kunto voi poiketa ilmoitetusta.
            </p>
          )}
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
          Viimeisin huoltotieto:{' '}
          {report.maintenance.label.toLocaleLowerCase('fi')}{' '}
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
        href={`https://palvelukartta.hel.fi/fi/unit/${trailId}`}
        target="_blank"
        rel="noreferrer"
      >
        Avaa Palvelukartassa
        <span className="sr-only"> (avautuu uuteen välilehteen)</span>
      </a>
    </div>
  );
}
