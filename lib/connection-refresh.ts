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
