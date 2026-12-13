// A channel can subscribe before or after the replication worker is ready.
// Wait briefly for the definitive signal. A late signal must still catch up.
export function connectionRefresh(refresh: () => void, fallbackMs = 180) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ready = false;
  const clear = () => { clearTimeout(timer); timer = undefined; };
  return {
    subscribed() {
      if (!ready && !timer) timer = setTimeout(() => { timer = undefined; refresh(); }, fallbackMs);
    },
    replicationReady() {
      clear();
      ready = true;
      refresh();
    },
    reset() {
      clear();
      ready = false;
    },
  };
}

// Supabase snapshots the access token when subscribe() constructs the first
// join payload. Reconnects are handled by the SDK after the initial join.
export function joinAfterAuth(
  prepare: () => Promise<void>,
  join: () => void,
  unavailable: () => void,
) {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retryMs = 500;
  const attempt = async () => {
    try {
      await prepare();
    } catch {
      if (cancelled) return;
      unavailable();
      timer = setTimeout(attempt, retryMs);
      retryMs = Math.min(retryMs * 2, 30000);
      return;
    }
    if (!cancelled) join();
  };
  void attempt();
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
