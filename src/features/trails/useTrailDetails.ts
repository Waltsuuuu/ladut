import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { DETAILS_FRESH_MS, detailsCache } from './detailsCache';

export function useTrailDetails(id: string) {
  const subscribe = useCallback(
    (listener: () => void) => detailsCache.subscribe(id, listener),
    [id],
  );
  const getSnapshot = useCallback(() => detailsCache.getSnapshot(id), [id]);
  const state = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => {
    void detailsCache.load(id);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void detailsCache.load(id);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [id]);

  useEffect(() => {
    if (state.loading || state.checkedAt === null) return;
    const timeout = window.setTimeout(
      () => void detailsCache.load(id),
      Math.max(0, state.checkedAt + DETAILS_FRESH_MS - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [id, state]);

  return {
    ...state,
    loading: state.loading || state.checkedAt === null,
    retry: () => void detailsCache.load(id, true),
  };
}
