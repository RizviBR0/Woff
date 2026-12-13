"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { createSpace, type Space } from "@/lib/actions";
import { rememberSpaceOwnership } from "@/lib/space-recovery";
import { measureOperation } from "@/lib/performance";
import { warmUploadLibrary } from "@/lib/upload-library";
import { stageUpload } from "@/lib/pending-upload";

export function useCreateSpace() {
  const [isCreating, setIsCreating] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const creatingRef = useRef(false);

  useEffect(() => {
    creatingRef.current = false;
    setIsCreating(false);
  }, [pathname]);

  useEffect(() => {
    const reset = () => {
      creatingRef.current = false;
      setIsCreating(false);
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      creatingRef.current = false;
    };
  }, []);

  const createAndNavigate = useCallback(async (files?: File[]): Promise<Space | null> => {
    if (creatingRef.current) return null;
    creatingRef.current = true;
    setIsCreating(true);

    try {
      // Fetch code in parallel with the action, never speculative room data.
      void import("@/components/space-container").catch(() => undefined);
      if (files?.length) warmUploadLibrary();
      const space = await measureOperation("room-create", () => createSpace());
      rememberSpaceOwnership(space);
      if (files?.length) stageUpload(space.id, files);
      router.push(`/${space.slug}`);
      return space;
    } catch (err) {
      console.error("Failed to create space:", err);
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to create space. Please try again.",
      );
      setIsCreating(false);
      creatingRef.current = false;
      return null;
    }
  }, [router]);

  return {
    isCreating,
    createAndNavigate,
  };
}
