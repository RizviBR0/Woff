"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { measureOperation } from "@/lib/performance";
import { createSpace } from "@/lib/actions";
import { rememberSpaceOwnership } from "@/lib/space-recovery";

interface NewRoomClientProps {
  initialError?: string | null;
  template?: "project-handoff";
}

export function NewRoomClient({ initialError = null, template }: NewRoomClientProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError);
  const [isCreating, setIsCreating] = useState(!initialError);
  const hasTriggeredRef = useRef(false);
  const inFlightRef = useRef(false);

  const startCreation = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsCreating(true);
    setError(null);
    try {
      void import("@/components/space-container").catch(() => undefined);
      const space = await measureOperation("room-create", () => createSpace(template));
      rememberSpaceOwnership(space);
      router.replace(`/${space.slug}`);
    } catch (err) {
      console.error("Failed to auto-create room from /new:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to create space. Please try again.",
      );
      setIsCreating(false);
      inFlightRef.current = false;
    }
  }, [router, template]);

  useEffect(() => {
    if (initialError) return;
    if (hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;
    void startCreation();
  }, [initialError, startCreation]);

  return (
    <main id="main-content" className="grid min-h-svh place-items-center bg-background p-5 text-foreground">
      <div className="w-full max-w-sm text-center">
        {!error ? (
          <div role="status" className="flex items-center justify-center gap-3">
            <Loader2 aria-hidden className="size-5 animate-spin text-[#ff5a00]" />
            <h1 className="text-lg font-medium tracking-tight">Creating your room…</h1>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="h-7 w-7" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight">Couldn’t create your room</h1>
              <p className="text-xs text-muted-foreground">{error}</p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Button
                variant="primary"
                onClick={() => void startCreation()}
                disabled={isCreating}
                className="w-full"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Try Again</span>
              </Button>

              <Button
                variant="ghost"
                asChild
                className="w-full gap-2 text-muted-foreground"
              >
                <Link href="/">
                  <ArrowLeft className="h-4 w-4" />
                  <span>Go to Homepage</span>
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
