"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { PaperPlane } from "./paper-plane";
import styles from "./file-drop-overlay.module.css";

export interface FileSelection {
  label: string;
  bytes: number;
  phase: "creating" | "opening";
}

interface FileDropOverlayProps {
  selection?: FileSelection | null;
  dropHint: string;
}

export function FileDropOverlay({ selection, dropHint }: FileDropOverlayProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dragging = !selection;
  // Switching from show() to showModal() restarts CSS animations. A drop
  // should keep the visible backdrop, while the file picker needs a fade-in.
  const [startedWithDrag] = useState(dragging);
  const message = dragging ? "Drop files here"
    : selection.phase === "creating" ? "Creating your room" : "Opening your room";

  useLayoutEffect(() => {
    const overlay = dialog.current!;
    // Keep the browser's drag target stable. Only lock the page once the
    // files have been accepted, while the room is being created.
    if (dragging) overlay.show();
    else overlay.showModal();
    return () => overlay.close();
  }, [dragging]);

  return createPortal(
    <dialog
      ref={dialog}
      className={styles.overlay}
      data-phase={selection?.phase ?? "drag"}
      data-enter={dragging || !startedWithDrag || undefined}
      data-lenis-prevent=""
      aria-labelledby="upload-title"
      onCancel={event => event.preventDefault()}
    >
      <div className={styles.content}>
        <div className={styles.scene} aria-hidden="true">
          <div className={styles.folder}>
            <div className={styles.back} />
            <div className={styles.pages}>
              <div className={styles.sheet}>
                <ArrowDown className={styles.arrow} strokeWidth={2.3} />
              </div>
            </div>
            <div className={styles.cover} />
          </div>
          {!dragging && (
            <div className={styles.flight}>
              <svg viewBox="0 0 250 190" fill="none">
                <path d="M80 57C86 27 138 52 140 28C142 8 111 16 123 34C138 54 173 55 196 34"
                  stroke="currentColor" strokeWidth="1.7" strokeDasharray="4 6" strokeLinecap="round" />
              </svg>
              <div className={styles.plane}><PaperPlane /></div>
            </div>
          )}
        </div>
        <div className={styles.status} role="status" aria-atomic="true">
          <h2 id="upload-title">{message}</h2>
          {dragging ? (
            <p>{dropHint}</p>
          ) : (
            <p>
              <bdi title={selection.label}>{selection.label}</bdi>
              <span>{formatBytes(selection.bytes)}</span>
            </p>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
