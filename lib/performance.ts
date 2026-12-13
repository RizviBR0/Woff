// Local User Timing entries only. The fixed vocabulary excludes identifiers and URLs.
type Operation = "room-create" | "note-create" | "note-save" | "message-send" |
  "upload-reserve" | "upload-metadata" | "upload-transfer" | "upload-publish" | "room-sync" | "drawing-export";

export async function measureOperation<T>(name: Operation, run: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await run();
  } finally {
    const label = "woff:" + name;
    try {
      performance.clearMeasures(label);
      performance.measure(label, { start, end: performance.now() });
    } catch { /* Timing support is optional. */ }
  }
}
