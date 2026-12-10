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
    const checkSession = () => {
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

    checkSession();
    window.addEventListener("focus", checkSession);
    window.addEventListener("pageshow", checkSession);
    document.addEventListener("visibilitychange", checkSession);
    return () => {
      currentRequest?.abort();
      window.removeEventListener("focus", checkSession);
      window.removeEventListener("pageshow", checkSession);
      document.removeEventListener("visibilitychange", checkSession);
    };
  }, [pathname]);

  return signedIn;
}
