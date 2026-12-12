// Only keep the selection in memory for the handoff to the new room.
let pending: { spaceId: string; files: File[] } | undefined;

export function stageUpload(spaceId: string, files: File[]) {
  pending = { spaceId, files };
}

export function takeUpload(spaceId: string) {
  const batch = pending;
  pending = undefined;
  return batch?.spaceId === spaceId ? batch.files : undefined;
}
