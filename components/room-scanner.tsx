"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";

export function RoomScanner({
  onRead,
  onClose,
}: {
  onRead: (text: string) => boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const modal = dialog.current!;
    const preview = video.current!;
    let scanner: import("qr-scanner").default | undefined;
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;
    modal.showModal();

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          toast.error("This browser can’t open a camera. Try entering the room code.");
          onClose();
          return;
        }
        const QrScanner = (await import("qr-scanner")).default;
        if (cancelled) return;
        scanner = new QrScanner(preview, ({ data }) => {
          if (!cancelled && onRead(data)) onClose();
        }, {
          preferredCamera: "environment",
          highlightScanRegion: true,
          highlightCodeOutline: true,
        });
        await scanner.start();
        if (cancelled) {
          scanner.stop();
          return;
        }
        timeout = setTimeout(() => {
          toast.error("Scan timed out. Try again or enter the room code.");
          onClose();
        }, 30000);
      } catch (error) {
        if (cancelled) return;
        toast.error(error instanceof Error && error.name === "NotAllowedError"
          ? "Camera permission denied. You can still enter the room code."
          : "Couldn’t start the camera. Try entering the room code.");
        onClose();
      }
    }

    void start();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      scanner?.destroy();
      modal.close();
    };
  }, [onRead, onClose]);

  return (
    <dialog
      ref={dialog}
      data-lenis-prevent
      aria-labelledby="scan-title"
      onCancel={onClose}
      className="m-auto w-[min(92vw,420px)] rounded-2xl bg-card p-6 text-foreground backdrop:bg-black/70"
    >
      <div className="mb-5 flex items-center justify-between gap-5">
        <h2 id="scan-title" className="text-xl font-semibold tracking-tight">Scan a room QR code</h2>
        <button type="button" aria-label="Cancel scan" onClick={onClose} className="rounded-full p-2 hover:bg-muted">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video muted playsInline ref={video} className="aspect-square max-h-[55svh] w-full object-cover" />
      </div>
    </dialog>
  );
}
