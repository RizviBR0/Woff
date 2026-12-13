"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isVerifiedSender } from "@/lib/account-helpers";

/** Presentation only; the server authorizes every account operation. */
export function useVerifiedSender() {
  const [signedIn, setSignedIn] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    let currentRequest: AbortController | undefined;
    let scheduled = 0;
    const checkSession = () => {
      scheduled = 0;
      if (document.visibilityState !== "visible") return;
      currentRequest?.abort();
      const request = new AbortController();
      currentRequest = request;
      void fetch("/api/auth/get-session?disableRefresh=true", {
        cache: "no-store", credentials: "same-origin", signal: request.signal,
      }).then(async (response) => {
        const session = response.ok ? await response.json() : null;
        if (!request.signal.aborted) setSignedIn(isVerifiedSender(session?.user ?? null));
      }).catch(() => {
        if (!request.signal.aborted) setSignedIn(false);
      });
    };

    // Focus, pageshow and visibility can all fire for one return to the tab.
    const scheduleCheck = () => {
      if (!scheduled) scheduled = window.requestAnimationFrame(checkSession);
    };
    scheduleCheck();
    window.addEventListener("focus", scheduleCheck);
    window.addEventListener("pageshow", scheduleCheck);
    document.addEventListener("visibilitychange", scheduleCheck);
    return () => {
      cancelAnimationFrame(scheduled);
      currentRequest?.abort();
      window.removeEventListener("focus", scheduleCheck);
      window.removeEventListener("pageshow", scheduleCheck);
      document.removeEventListener("visibilitychange", scheduleCheck);
    };
  }, [pathname]);

  return signedIn;
}
