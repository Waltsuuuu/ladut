import { useEffect, useState } from 'react';
import { parseTrailDetails } from './details';
import type { TrailDetailsData } from './details';

export function useTrailDetails(id: string) {
  const [data, setData] = useState<TrailDetailsData | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    const timeout = window.setTimeout(() => controller.abort(), 25_000);
    const interval = window.setInterval(
      () => setRevision((value) => value + 1),
      15 * 60_000,
    );
    const onVisible = () => {
      if (document.visibilityState === 'visible')
        setRevision((value) => value + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    void (async () => {
      try {
        const response = await fetch(
          `/api/trail-details.php?id=${encodeURIComponent(id)}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error('Details unavailable');
        const result = parseTrailDetails(await response.json(), id);
        if (active) {
          setData(result);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      } finally {
        window.clearTimeout(timeout);
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [id, revision]);
  return {
    data,
    error,
    loading,
    retry: () => setRevision((value) => value + 1),
  };
}
