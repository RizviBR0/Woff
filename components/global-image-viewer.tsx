"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight, ChevronLeft, ChevronRight, Download, Edit3, FolderArchive,
  ImageOff, Loader2, RotateCw, X,
} from "lucide-react";
import { toast } from "sonner";
import { downloadFileFromUrl, triggerBlobDownload } from "@/lib/download";
import { addArchiveFiles, generateArchive } from "@/lib/archive";
import { formatBytes } from "@/lib/utils";
import type { UploadedFileItem } from "./entries/entry-types";
import { PaperPlane } from "./paper-plane";
import styles from "./image-viewer.module.css";

interface GlobalImageViewerProps {
  images: string[];
  items?: UploadedFileItem[];
  previewRoot?: PreviewRoot;
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
  getDownloadFilename?: (index: number) => string;
  onEdit?: (imageUrl: string, index: number) => void;
}

function OpeningImage() {
  const sky = useId();
  return (
    <div className={styles.loading} role="status">
      <div className={styles.prints} aria-hidden="true">
        <div className={styles.print}>
          <svg viewBox="0 0 144 100" fill="none">
            <defs>
              <linearGradient id={sky} x2="0" y2="1">
                <stop stopColor="#7797bd" />
                <stop offset=".52" stopColor="#ffbf93" />
                <stop offset=".75" stopColor="#ffe3ad" />
              </linearGradient>
            </defs>
            <path fill={`url(#${sky})`} d="M0 0h144v100H0z" />
            <circle cx="42" cy="46" r="14" fill="#fff4cc" />
            <path fill="#fff8e1" opacity=".56" d="M6 35l22-3 6 1 13-1-10 2zM78 13l17-3 14 1 16-1-22 3z" />
            <path fill="#a47c85" d="M0 64l12-7 12 5 18-8 10 4 26-16 20 13 21-8 25 14v39H0z" />
            <path fill="#605c79" d="M0 54l17 7 9-1 36 14 30-13 12 1 40-22v60H0z" />
            <path fill="#354261" d="M0 64l25 6 11-1 30 12 23-6 13-7 10 2 32-13v43H0z" />
            <path fill="#172a44" d="M0 80l27-6 62 17 32-11 23-16v36H0z" />
            <path d="M55 83C85 60 114 72 102 82S78 69 99 56C112 48 125 44 131 27"
              stroke="#fff" strokeLinecap="round" strokeWidth="1.6" strokeDasharray="3 5" />
          </svg>
          <div className={styles.plane}><PaperPlane /></div>
        </div>
      </div>
      <span>Opening image</span>
    </div>
  );
}

type PreviewRoot = RefObject<HTMLDivElement>;

// Copy pixels only from this entry's mounted images. Never fetch a thumbnail
// or retain any photo data after the viewer closes.
function findPreview(root: PreviewRoot | undefined, url: string) {
  return Array.from(root?.current?.querySelectorAll("img") ?? [])
    .find(image => image.getAttribute("src") === url);
}

function paintPreview(canvas: HTMLCanvasElement, image: HTMLImageElement, limit: number) {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!image.complete || !width || !height) return false;
  const scale = Math.min(1, limit / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return false;
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return true;
  } catch {
    return false;
  }
}

function ImageStage({ url, name, previewRoot, thumbnail, onRetry }: {
  url: string;
  name: string;
  previewRoot?: PreviewRoot;
  thumbnail: RefObject<HTMLCanvasElement>;
  onRetry: () => void;
}) {
  const image = useRef<HTMLImageElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [hasPreview, setHasPreview] = useState(false);

  useLayoutEffect(() => {
    const original = image.current;
    if (!original) return;
    const source = findPreview(previewRoot, url);
    let active = true;
    const showPreview = () => {
      if (!source || !preview.current || !paintPreview(preview.current, source, 1600)) return;
      if (source.naturalWidth > preview.current.width) {
        preview.current.style.width = `${source.naturalWidth}px`;
      }
      setHasPreview(true);
    };
    const loaded = async () => {
      // Wait for decoding as well as network completion before removing the print.
      try { await original.decode(); } catch { /* Some formats can display without decode(). */ }
      if (!active) return;
      if (thumbnail.current && paintPreview(thumbnail.current, original, 112)) {
        thumbnail.current.hidden = false;
      }
      setState("ready");
    };
    const failed = () => setState("failed");

    if (original.complete) {
      if (original.naturalWidth) void loaded();
      else failed();
    } else {
      showPreview();
      source?.addEventListener("load", showPreview);
      original.addEventListener("load", loaded);
      original.addEventListener("error", failed);
    }
    return () => {
      active = false;
      source?.removeEventListener("load", showPreview);
      original.removeEventListener("load", loaded);
      original.removeEventListener("error", failed);
    };
  }, [previewRoot, thumbnail, url]);

  if (state === "failed") {
    return (
      <div className={styles.error} role="alert">
        <ImageOff size={32} strokeWidth={1.5} aria-hidden />
        <p>Couldn’t open this image</p>
        <div>
          <button type="button" onClick={onRetry}><RotateCw size={16} /> Try again</button>
          <a href={url} target="_blank" rel="noopener noreferrer">Open in new tab <ArrowUpRight size={16} /></a>
        </div>
      </div>
    );
  }

  return (
    <>
      {state === "loading" && (
        <>
          <canvas ref={preview} className={styles.photo} hidden={!hasPreview} aria-hidden />
          {hasPreview ? (
            <div role="status" className={styles.progress}>
              <span className="sr-only">Loading full size</span>
            </div>
          ) : <OpeningImage />}
        </>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- private originals require the room session */}
      <img ref={image} src={url} alt={name} decoding="async" draggable={false}
        className={styles.photo} data-reveal={!hasPreview} hidden={state !== "ready"} />
    </>
  );
}

function Thumbnail({ src, index, previewRoot, current, activeThumb, onSelect }: {
  src: string;
  index: number;
  previewRoot?: PreviewRoot;
  current: boolean;
  activeThumb?: RefObject<HTMLCanvasElement>;
  onSelect: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const source = findPreview(previewRoot, src);
    const canvas = button.current?.querySelector("canvas");
    if (!source || !canvas) return;
    const draw = () => {
      if (paintPreview(canvas, source, 112)) canvas.hidden = false;
    };
    draw();
    source.addEventListener("load", draw);
    return () => source.removeEventListener("load", draw);
  }, [previewRoot, src]);

  useLayoutEffect(() => {
    if (current) button.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);

  return (
    <button type="button" className={styles.thumbnail} ref={button} onClick={onSelect}
      aria-label={`View image ${index + 1}`} aria-current={current ? "true" : undefined}>
      <canvas ref={activeThumb} hidden aria-hidden />
      <span>{index + 1}</span>
    </button>
  );
}

export function GlobalImageViewer({
  images, items, previewRoot, initialIndex = 0, isOpen, onClose, getDownloadFilename, onEdit,
}: GlobalImageViewerProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [retry, setRetry] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const activeThumb = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setCurrentIndex(initialIndex);
  }, [initialIndex, isOpen]);

  if (!isOpen || !images.length) return null;
  const safeIndex = Math.min(Math.max(0, currentIndex), images.length - 1);
  const currentUrl = images[safeIndex];
  const item = items?.find(file => file.url === currentUrl);
  const name = item?.name || getDownloadFilename?.(safeIndex) || `Image ${safeIndex + 1}`;
  const multiple = images.length > 1;
  const dimensions = item?.width && item.height ? `${item.width} × ${item.height}` : null;

  const navigate = (direction: number) => {
    setCurrentIndex((safeIndex + direction + images.length) % images.length);
  };

  const downloadImage = async (dataUrl: string, filename: string) => {
    if (isDownloading) return;
    setIsDownloading(true);
    const toastId = toast.loading("Preparing image for download...");
    try {
      if (dataUrl.startsWith("data:")) {
        const fetchRes = await fetch(dataUrl);
        const blob = await fetchRes.blob();
        triggerBlobDownload(blob, filename);
      } else {
        await downloadFileFromUrl(dataUrl, filename);
      }
      toast.success("Download started", { id: toastId });
    } catch {
      toast.error("Failed to download image", { id: toastId });
      window.open(dataUrl, "_blank", "noopener,noreferrer");
    } finally {
      setIsDownloading(false);
    }
  };

  const downloadAllAsZip = async () => {
    if (isZipping) return;
    setIsZipping(true);
    const controller = new AbortController();
    const cancelAction = { label: "Cancel", onClick: () => controller.abort() };
    const toastId = toast.loading(`Preparing ZIP archive for ${images.length} photos...`, { action: cancelAction });
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();

      await addArchiveFiles(
        zip,
        images.map((url, index) => ({
          url,
          name: getDownloadFilename?.(index) || `photo-${index + 1}.${url.startsWith("data:image/jpeg") ? "jpg" : "png"}`,
        })),
        {
          signal: controller.signal,
          onProgress: (done, total) =>
            toast.loading(`Preparing ZIP: ${done}/${total} photos`, { id: toastId, action: cancelAction }),
        }
      );

      const zipBlob = await generateArchive(zip, { signal: controller.signal });
      triggerBlobDownload(zipBlob, `photos-${Date.now()}.zip`);
      toast.success("ZIP download started", { id: toastId });
    } catch (error) {
      if (controller.signal.aborted) {
        toast.message("ZIP cancelled", { id: toastId });
      } else {
        toast.error(error instanceof Error ? error.message : "Failed to create ZIP archive", { id: toastId });
      }
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.backdrop} />
        <Dialog.Content
          ref={viewer}
          className={styles.viewer}
          aria-describedby={undefined}
          onOpenAutoFocus={event => {
            event.preventDefault();
            previousFocus.current = document.activeElement as HTMLElement;
            viewer.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            previousFocus.current?.focus({ preventScroll: true });
          }}
          onKeyDown={event => {
            if (event.altKey || event.ctrlKey || event.metaKey || !multiple) return;
            if (event.key === "ArrowLeft") navigate(-1);
            else if (event.key === "ArrowRight") navigate(1);
            else return;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <header className={styles.header}>
            <div className={styles.file} aria-live="polite" aria-atomic="true">
              <Dialog.Title title={name} dir="auto">{name}</Dialog.Title>
              <p>
                {multiple && <span>{safeIndex + 1} of {images.length}</span>}
                {dimensions && <span className={styles.dimensions}>{dimensions}</span>}
                {item?.size ? <span>{formatBytes(item.size)}</span> : null}
              </p>
            </div>
            <div className={styles.tools}>
              {multiple && (
                <button type="button" disabled={isZipping} onClick={downloadAllAsZip}
                  aria-label={isZipping ? "Creating ZIP" : "Download all images as ZIP"}
                  title="Download all images as ZIP" className={styles.archive}>
                  {isZipping ? <Loader2 className="animate-spin" /> : <FolderArchive />}
                  <span>{isZipping ? "Creating ZIP…" : "Download all (.zip)"}</span>
                </button>
              )}
              {onEdit && (
                <button type="button" onClick={() => onEdit(currentUrl, safeIndex)}
                  title="Edit image" aria-label="Edit image"><Edit3 /></button>
              )}
              <button type="button" disabled={isDownloading}
                onClick={() => downloadImage(currentUrl, getDownloadFilename?.(safeIndex) || item?.name || `image-${Date.now()}.png`)}
                title="Download image" aria-label={isDownloading ? "Downloading image" : "Download image"}>
                {isDownloading ? <Loader2 className="animate-spin" /> : <Download />}
              </button>
              <Dialog.Close className={styles.close} title="Close (Esc)" aria-label="Close image viewer">
                <X />
              </Dialog.Close>
            </div>
          </header>

          <div className={styles.stage}
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}
            onTouchStart={event => {
              const finger = event.touches[0];
              touch.current = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null;
            }}
            onTouchEnd={event => {
              const start = touch.current;
              touch.current = null;
              if (!multiple || !start || event.touches.length) return;
              const dx = event.changedTouches[0].clientX - start.x;
              const dy = event.changedTouches[0].clientY - start.y;
              if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5)) navigate(dx < 0 ? 1 : -1);
            }}
          >
            <ImageStage key={`${safeIndex}-${retry}-${currentUrl}`}
              url={currentUrl} name={name} previewRoot={previewRoot}
              thumbnail={activeThumb} onRetry={() => setRetry(value => value + 1)} />
          </div>

          {multiple && (
            <div className={styles.gallery}>
              <button type="button" className={styles.previous} onClick={() => navigate(-1)}
                title="Previous image (←)" aria-label="Previous image"><ChevronLeft /></button>
              <div className={styles.strip} role="group" aria-label="Images">
                {images.map((src, i) => (
                  <Thumbnail key={`${i}-${src}`} src={src} index={i} previewRoot={previewRoot}
                    current={i === safeIndex} activeThumb={i === safeIndex ? activeThumb : undefined}
                    onSelect={() => setCurrentIndex(i)} />
                ))}
              </div>
              <button type="button" className={styles.next} onClick={() => navigate(1)}
                title="Next image (→)" aria-label="Next image"><ChevronRight /></button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
