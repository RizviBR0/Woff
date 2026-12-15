"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Clock3, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { validateFiles } from "@/lib/validate-files";
import { Button } from "@/components/ui/button";
import { useCreateSpace } from "@/lib/hooks/use-create-space";
import { FileDropOverlay, type FileSelection } from "./file-drop-overlay";
import styles from "./hero.module.css";

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

export function HomeSharing() {
  const { createAndNavigate, isCreating } = useCreateSpace();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selection, setSelection] = useState<FileSelection | null>(null);
  const busy = useRef(false);

  const start = useCallback(async (files?: FileList | null) => {
    if (busy.current || (files && !files.length)) return;
    const batch = files ? Array.from(files) : undefined;
    if (batch) {
      try {
        validateFiles(batch);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Unable to share these files.");
        return;
      }
    }
    busy.current = true;
    if (batch) {
      setSelection({
        label: batch.length === 1 ? batch[0].name : `${batch.length} files`,
        bytes: batch.reduce((total, file) => total + file.size, 0),
        phase: "creating",
      });
    }
    const room = await createAndNavigate(batch);
    if (!room) {
      busy.current = false;
      setSelection(null);
    } else if (batch) {
      setSelection(current => current && { ...current, phase: "opening" });
    }
  }, [createAndNavigate]);

  useEffect(() => {
    let depth = 0;
    const clear = () => {
      depth = 0;
      setDragging(false);
    };
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth++;
      if (!busy.current) setDragging(true);
    };
    const leave = () => {
      if (--depth <= 0) clear();
    };
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const drop = (event: DragEvent) => {
      clear();
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer?.files.length) void start(event.dataTransfer.files);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        busy.current = false;
        clear();
        setSelection(null);
      }
    };

    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", clear);
    window.addEventListener("blur", clear);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", clear);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pageshow", restore);
    };
  }, [start]);

  return (
    <>
      <div className={styles.actions}>
        <Button
          id="hero-start-sharing"
          variant="primary"
          type="button"
          onClick={() => void start()}
          disabled={isCreating}
          className={styles.start}
        >
          {isCreating ? <>Creating… <Loader2 size={19} className="animate-spin" aria-hidden /></> :
            <>Start sharing <ArrowRight size={20} aria-hidden /></>}
        </Button>
        <input
          type="file"
          ref={input}
          hidden
          multiple
          onChange={(event) => {
            const field = event.currentTarget;
            if (field.files?.length) void start(field.files);
            field.value = "";
          }}
        />
        <Button
          variant="secondary"
          type="button"
          onClick={() => input.current?.click()}
          disabled={isCreating}
          className={styles.browse}
        >
          <Upload size={18} aria-hidden />
          <span><span className="hidden min-[821px]:inline">Drop or </span><span className="min-[821px]:lowercase">Choose files</span></span>
        </Button>
      </div>
      <p className={styles.expiry}>
        <Clock3 size={15} aria-hidden />
        Free rooms expire after 48 hours.
      </p>
      {(dragging || selection) && (
        <FileDropOverlay selection={selection} dropHint="Your files will upload to a new room." />
      )}
    </>
  );
}
