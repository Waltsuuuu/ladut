export const SYNC_KEY = 'antin-ladut.device-sync.v1';

export interface SyncDraft {
  deviceId: string;
  pending: boolean;
}

export function parseSyncDraft(raw: string | null): SyncDraft | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !value ||
      typeof value !== 'object' ||
      !('deviceId' in value) ||
      typeof value.deviceId !== 'string' ||
      !/^[a-f0-9]{32}$/.test(value.deviceId) ||
      !('pending' in value) ||
      typeof value.pending !== 'boolean'
    )
      return null;
    return { deviceId: value.deviceId, pending: value.pending };
  } catch {
    return null;
  }
}

export function keepLocalDraft(
  draft: SyncDraft | null,
  deviceId: string,
  editedDuringLoad: boolean,
): boolean {
  return Boolean(
    draft?.deviceId === deviceId && (draft.pending || editedDuringLoad),
  );
}
