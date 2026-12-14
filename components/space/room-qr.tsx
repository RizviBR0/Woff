"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Loader2, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function RoomQr({ url }: { url: string }) {
  const [image, setImage] = useState<string | null>("");

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((qr) => qr.toDataURL(url, { scale: 16, margin: 4 }))
      .then((data) => { if (!cancelled) setImage(data); })
      .catch(() => { if (!cancelled) setImage(null); });
    return () => { cancelled = true; };
  }, [url]);

  if (image === null) {
    return <p role="status" className="text-center text-xs text-muted-foreground">QR unavailable. Use the invitation link.</p>;
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="Enlarge room QR code"
          disabled={!image}
          className="group flex w-full flex-col items-center gap-1.5 rounded-xl focus-visible:outline-offset-4"
        >
          <span className="grid aspect-square w-full place-items-center overflow-hidden rounded-[10px] bg-white shadow-sm ring-1 ring-black/10 transition-shadow group-hover:ring-orange-500">
            {image ? (
              <Image src={image} alt="Scan to join this room" width={147} height={147} className="w-full [image-rendering:pixelated]" unoptimized />
            ) : <Loader2 className="size-5 animate-spin text-zinc-700" />}
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground group-hover:text-foreground min-[380px]:text-xs">
            Scan to join <Maximize2 size={12} aria-hidden />
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-[400px] gap-4 bg-card p-5">
        <DialogTitle>Scan to join</DialogTitle>
        <DialogDescription className="sr-only">Point your phone camera at the QR code to open the invitation link.</DialogDescription>
        {image && <Image src={image} width={640} height={640} unoptimized alt="Room invitation QR code" className="mx-auto h-auto w-full max-w-[calc(100dvh-8rem)] rounded-xl" />}
      </DialogContent>
    </Dialog>
  );
}
