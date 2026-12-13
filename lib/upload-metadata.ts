// Optional metadata must never consume a network transfer slot.
export function collectMetadata<T>(
  count: number,
  read: (index: number) => Promise<T>,
  signal: AbortSignal,
  onReady: (index: number, value: T) => void,
) {
  let cursor = 0;
  let closed = false;
  const workers = Array.from({ length: Math.min(2, count) }, async () => {
    while (!closed && !signal.aborted && cursor < count) {
      const index = cursor++;
      try {
        const value = await read(index);
        if (!closed && !signal.aborted) onReady(index, value);
      } catch { /* A missing poster must not reject the file. */ }
    }
  });
  const done = Promise.all(workers);
  return async (graceMs = 150) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([done, new Promise<void>(resolve => { timer = setTimeout(resolve, graceMs); })]);
    clearTimeout(timer);
    closed = true;
  };
}

export function createProgress() {
  let value = 0;
  const listeners = new Set<() => void>();
  return {
    read: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(next: number) {
      if (value === next) return;
      value = next;
      listeners.forEach(listener => listener());
    },
  };
}
