import type { Entry } from "../components/entries/entry-types";

export type Transfer = {
  id: string;
  count: number;
  presentation: "files" | "photos" | "drawing";
};

export type StartTransfer = (transfer: Transfer, bytes: number) => (published?: boolean) => void;

const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function isTransferId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

// The same batch may still be in Presence when its committed row arrives.
// Match by sender and operation, never by filename, arrival order or file size.
export function transferKey(entry: Entry): string | undefined {
  if (entry.kind !== "file") return;
  const id = entry.incoming?.id ?? (entry.id.startsWith("placeholder-")
    ? entry.id.slice("placeholder-".length) : entry.meta?.items?.[0]?.transferId);
  if (isTransferId(id)) return `upload:${entry.created_by_device_id}:${id}`;
}

export function incomingTransfers(
  state: Record<string, { transfers?: unknown }[]>,
  currentUser: string,
  spaceId: string,
): Entry[] {
  const pending = new Map<string, Entry>();
  for (const [sender, sessions] of Object.entries(state)) {
    if (sender === currentUser || !isTransferId(sender)) continue;
    for (const session of sessions) {
      if (!Array.isArray(session.transfers)) continue;
      // Presence is an untrusted hint. Never render names, URLs, or markup from it.
      for (const item of session.transfers.slice(0, 4)) {
        if (!item || !isTransferId(item.id) || !Number.isInteger(item.count)
          || item.count < 1 || item.count > 20
          || !["files", "photos", "drawing"].includes(item.presentation)) continue;
        const id = `incoming-${sender}-${item.id}`;
        pending.set(id, {
          id, space_id: spaceId, kind: "file", text: null, meta: null,
          created_by_device_id: sender, created_at: new Date().toISOString(),
          incoming: { id: item.id, count: item.count, presentation: item.presentation },
        });
      }
    }
  }
  return [...pending.values()];
}

// Delay only the hint for quick transfers. File upload and publication never wait.
export function createTransferTracker() {
  const active = new Map<string, Transfer>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let send: ((transfers: Transfer[]) => void) | undefined;
  function after(ms: number, fn: () => void) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms);
    timers.add(timer);
    return timer;
  }
  const publish = () => send?.([...active.values()]);
  const start: StartTransfer = (transfer, bytes) => {
    const show = () => { active.set(transfer.id, transfer); publish(); };
    const timer = bytes >= 1024 * 1024 ? undefined : after(400, show);
    if (!timer) show();
    return (published = false) => {
      if (timer) { clearTimeout(timer); timers.delete(timer); }
      if (active.get(transfer.id) !== transfer) return;
      const remove = () => {
        if (active.get(transfer.id) !== transfer) return;
        active.delete(transfer.id);
        publish();
      };
      // Let replication replace the shimmer directly, even if the HTTP reply wins.
      if (published) after(900, remove);
      else remove();
    };
  };
  return {
    start,
    connect(track: typeof send) { send = track; publish(); },
    dispose() {
      send = undefined;
      timers.forEach(clearTimeout);
      timers.clear();
      active.clear();
    },
  };
}
