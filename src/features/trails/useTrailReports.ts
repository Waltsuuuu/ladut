import { useEffect, useState } from 'react';
import { parseReports } from './reports';
import type { ReportsSnapshot } from './reports';

export function useTrailReports(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<ReportsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let cancelled = false;
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    const poll = window.setInterval(
      () => setRevision((value) => value + 1),
      5 * 60_000,
    );
    setLoading(true);
    void (async () => {
      try {
        const response = await fetch('/api/trails.php', {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error('Reports unavailable');
        const data = parseReports(await response.json());
        if (!cancelled) {
          setSnapshot(data);
          setError(null);
        }
      } catch {
        if (!cancelled)
          setError(
            'Latutietojen päivitys ei onnistunut. Tarkista yhteys ja yritä uudelleen.',
          );
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
      window.clearInterval(poll);
    };
  }, [enabled, revision]);

  return {
    snapshot,
    loading,
    error,
    refresh: () => setRevision((value) => value + 1),
  };
}
