import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  formatMaintenanceAge,
  formatReportAge,
  formatReportTime,
  reportAge,
} from './reports';
import type { TrailReport } from './reports';
import { Icon } from '../../app/Icon';

interface Props {
  onMap: () => void;
  report: TrailReport | undefined;
  loading: boolean;
  hasSnapshot: boolean;
  refreshFailed: boolean;
  expansion?: ReactNode;
  expansionIndicator: ReactNode;
}

export function TrailCondition({
  onMap,
  report,
  loading,
  hasSnapshot,
  refreshFailed,
  expansion,
  expansionIndicator,
}: Props) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    if (!report) return;
    const interval = window.setInterval(update, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') update();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [report]);
  const condition = report?.condition;
  const maintenance = report?.maintenance;
  const age = condition ? reportAge(condition, now) : null;
  const neutral = age !== 'current' || refreshFailed;
  return (
    <div className="trail-condition">
      {condition && age === 'old' && (
        <div className="stale-report">
          <strong>
            Vanha raportti · {formatReportAge(condition.reportedAt, now)}
          </strong>
          <p>Kunto voi olla muuttunut.</p>
        </div>
      )}
      <div className="condition-summary">
        {condition ? (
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
        ) : null}
        {maintenance && (
          <p className="maintenance-report">
            {reportAge(maintenance, now) === 'future'
              ? 'Huoltotieto: '
              : `${maintenance.value === 'maintenance_finished' ? 'Huollettu' : maintenance.label} `}
            <time
              dateTime={maintenance.reportedAt}
              title={formatReportTime(maintenance.reportedAt)}
            >
              {formatMaintenanceAge(maintenance.reportedAt, now)}
            </time>
          </p>
        )}
      </div>
      {report?.notice && (
        <details className="source-notice">
          <summary>
            Lähteen huomautus
            {reportAge(report.notice, now) !== 'current' ? ' (vanha)' : ''}
          </summary>
          <p>{report.notice.text}</p>
          <p className="report-time">
            <time dateTime={report.notice.reportedAt}>
              {formatReportTime(report.notice.reportedAt)}
            </time>
          </p>
        </details>
      )}
      {expansion && (
        <div className="trail-expansion-container">{expansion}</div>
      )}
      <div className="trail-report-row">
        {condition ? (
          <p className="report-time">
            Raportti:{' '}
            <time dateTime={condition.reportedAt}>
              {formatReportTime(condition.reportedAt)}
            </time>
          </p>
        ) : (
          <p className="condition-unavailable">
            {loading && !hasSnapshot
              ? 'Haetaan kuntotietoja…'
              : !hasSnapshot
                ? 'Kuntotietoja ei juuri nyt saada'
                : 'Lähteessä ei ole kuntoraporttia tälle ladulle'}
          </p>
        )}
        {expansionIndicator}
      </div>
      <button type="button" className="button map-button" onClick={onMap}>
        <Icon name="map" />
        Kartta
      </button>
    </div>
  );
}
