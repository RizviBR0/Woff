"use client";

import { useEffect, useState } from "react";

// Both SSR and the browser's hydration render start without a local clock.
export function useClientNow(refreshMilliseconds = 0, deadline?: string | null): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const current = Date.now();
    setNow(current);
    if (refreshMilliseconds <= 0) return;
    const interval = window.setInterval(() => setNow(Date.now()), refreshMilliseconds);
    const delay = deadline ? Date.parse(deadline) - current : 0;
    // The interval keeps distant deadlines current without overflowing setTimeout.
    const timeout = delay > 0 && delay <= 2_147_483_647
      ? window.setTimeout(() => setNow(Date.now()), delay)
      : undefined;
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [refreshMilliseconds, deadline]);
  return now;
}
