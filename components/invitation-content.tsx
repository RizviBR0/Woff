"use client";

import { lazy, Suspense, type ComponentProps } from "react";
import { PageLoadingSkeleton } from "@/components/ui/skeleton";

// Keep the same Suspense tree on server and client so useId-based controls
// retain their ARIA relationships while the selected bundle hydrates.
const Room = lazy(() => import("./space-container").then(m => ({ default: m.SpaceContainer })));
const Note = lazy(() => import("./note-editor").then(m => ({ default: m.NoteEditor })));

export function InvitedRoom(props: ComponentProps<typeof Room>) {
  return <Suspense fallback={<PageLoadingSkeleton />}><Room {...props} /></Suspense>;
}

export function InvitedNote(props: ComponentProps<typeof Note>) {
  return <Suspense fallback={<PageLoadingSkeleton />}><Note {...props} /></Suspense>;
}
