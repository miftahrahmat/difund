export function selectionKey(ids: string[], since: string, until: string): string {
  return JSON.stringify([[...ids].sort(), since, until]);
}

export function canPull(previewKey: string | null, currentKey: string, busy: string | null): boolean {
  return previewKey !== null && previewKey === currentKey && !busy;
}
