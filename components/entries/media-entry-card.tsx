"use client";

import { TimelineImage } from "./timeline-image";
import { loadUploadLibrary } from "@/lib/upload-library";
import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Edit3, Eye, ImageOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  createUploadedEntry,
  createUploadIntents,
  cancelUploadIntents,
} from "@/lib/actions";
import { authorizeUpload, getBrowserDataToken } from "@/lib/supabase-browser";
import {
  isSafeLegacyMediaUrl,
  parseLegacyPhotosText,
  type Entry,
  type UploadedFileItem,
} from "./entry-types";

const GlobalImageViewer = dynamic(
  () =>
    import("../global-image-viewer").then((module) => module.GlobalImageViewer),
  { ssr: false },
);

const ImageMarkupEditor = dynamic(
  () =>
    import("../image-markup-editor").then((module) => module.ImageMarkupEditor),
  { ssr: false },
);

interface MediaEntryCardProps {
  entry: Entry;
  onNewEntry?: (entry: Entry) => void;
  canWrite?: boolean;
}

function ShimmerImage({
  src,
  alt,
  dimensions,
  className = "",
  containerClassName = "",
  onClick,
}: {
  src: string;
  alt: string;
  dimensions?: UploadedFileItem;
  className?: string;
  containerClassName?: string;
  onClick?: () => void;
}) {
  const [loadedSrc, setLoaded] = useState<string>();
  const [failedSrc, setErrored] = useState<string>();
  const loaded = loadedSrc === src;
  const errored = failedSrc === src;

  return (
    <div
      className={`relative overflow-hidden ${containerClassName}`}
      onClick={onClick}
    >
      {!loaded && !errored && (
        <div className="absolute inset-0 z-0 bg-muted/60 backdrop-blur-sm overflow-hidden animate-in fade-in duration-150">
          <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/20 dark:via-white/10 to-transparent pointer-events-none" />
        </div>
      )}
      {errored ? (
        <div className="flex min-h-[120px] w-full flex-col items-center justify-center gap-1.5 bg-muted/40 p-4 text-xs text-muted-foreground">
          <ImageOff className="h-5 w-5 opacity-70" aria-hidden="true" />
          <span>Image unavailable</span>
        </div>
      ) : (
        <TimelineImage
          width={dimensions?.width}
          height={dimensions?.height}
          src={src}
          alt={alt}
          onLoad={() => setLoaded(src)}
          onError={() => setErrored(src)}
          className={`${className} transition-opacity duration-150 ${
            loaded ? "opacity-100 blur-0 scale-100" : "opacity-0 blur-sm scale-[0.98]"
          }`}
        />
      )}
    </div>
  );
}

function isSafePreviewUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  if (url.startsWith("blob:")) return true;
  return isSafeLegacyMediaUrl(url);
}

export function MediaEntryCard({ entry, onNewEntry, canWrite = true }: MediaEntryCardProps) {
  const previewRoot = useRef<HTMLDivElement>(null);
  const [showGallery, setShowGallery] = useState(false);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [markupImage, setMarkupImage] = useState<string | null>(null);

  // Extract media items
  const items: UploadedFileItem[] = (() => {
    if (Array.isArray(entry.meta?.items)) return entry.meta.items;
    return [];
  })();

  const previewUrls: string[] = Array.isArray(entry.meta?.previewUrls)
    ? entry.meta.previewUrls.filter(isSafePreviewUrl)
    : [];

  // Parse legacy drawing or photo text safely (only data:image/ or /api/files/)
  const drawingDataUrl = (() => {
    if (entry.text?.startsWith("DRAWING:")) {
      const candidate = entry.text.slice("DRAWING:".length).trim();
      return isSafeLegacyMediaUrl(candidate) ? candidate : null;
    }
    if (entry.meta?.type === "drawing" && isSafePreviewUrl(entry.meta?.previewUrl)) {
      return entry.meta.previewUrl;
    }
    return null;
  })();

  const singlePhotoUrl = (() => {
    if (entry.text?.startsWith("PHOTO:")) {
      const candidate = entry.text.slice("PHOTO:".length).trim();
      return isSafeLegacyMediaUrl(candidate) ? candidate : null;
    }
    if (isSafePreviewUrl(entry.meta?.url)) {
      return entry.meta.url;
    }
    return null;
  })();

  const legacyPhotosUrls = (() => {
    if (entry.text?.startsWith("PHOTOS:")) {
      return parseLegacyPhotosText(entry.text.slice("PHOTOS:".length));
    }
    return [];
  })();

  const handleOpenGallery = (images: string[], index = 0) => {
    setGalleryImages(images);
    setGalleryIndex(index);
    setShowGallery(true);
  };

  const handleSaveMarkup = async (blob: Blob) => {
    if (!canWrite || !onNewEntry) {
      throw new Error("This room cannot receive the edited image right now");
    }
    const file = new File([blob], `markup-${Date.now()}.png`, {
      type: "image/png",
    });
    const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const apiKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!projectUrl || !apiKey) {
      throw new Error("Upload service is not configured");
    }

    const dimensions = typeof createImageBitmap === "function"
      ? createImageBitmap(file).then(bitmap => {
          const size = { width: bitmap.width, height: bitmap.height };
          bitmap.close();
          return size;
        }).catch(() => ({}))
      : Promise.resolve({});
    void getBrowserDataToken().catch(() => undefined);
    const library = loadUploadLibrary();
    void library.catch(() => undefined);
    let reservedPath: string | null = null;

    try {
      const intents = await createUploadIntents(entry.space_id, [
        { name: file.name, size: file.size, type: file.type },
      ]);

      const intent = intents[0];
      if (!intent) {
        throw new Error("Unable to reserve upload");
      }
      reservedPath = intent.path;

      const parsedUrl = new URL(projectUrl);
      const projectId = parsedUrl.hostname.endsWith(".supabase.co")
        ? parsedUrl.hostname.split(".")[0]
        : null;
      const storageOrigin = projectId
        ? `https://${projectId}.storage.supabase.co`
        : parsedUrl.origin;
      const { Upload } = await library;

      await new Promise<void>((resolve, reject) => {
        const upload = new Upload(file, {
          endpoint: `${storageOrigin}/storage/v1/upload/resumable`,
          retryDelays: [0, 3000, 5000, 10_000],
          headers: { apikey: apiKey },
          onBeforeRequest: authorizeUpload,
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          chunkSize: 6 * 1024 * 1024,
          metadata: {
            bucketName: intent.bucket,
            objectName: intent.path,
            contentType: file.type,
            cacheControl: "0",
          },
          onError: reject,
          onSuccess: () => resolve(),
        });
        upload.start();
      });

      const created = await createUploadedEntry(
        entry.space_id,
        [
          {
            path: intent.path,
            name: file.name,
            type: file.type,
            size: file.size,
            ...(await dimensions),
          },
        ],
        "drawing",
      );
      reservedPath = null;
      onNewEntry(created as Entry);
      toast.success("Annotated image sent");
    } catch (error) {
      if (reservedPath) {
        await cancelUploadIntents(entry.space_id, [reservedPath]).catch(() => undefined);
      }
      throw error;
    }
  };

  const renderMediaContent = () => {
    // Drawing presentation
    if (drawingDataUrl || (items.length === 1 && entry.meta?.presentation === "drawing")) {
      const src = drawingDataUrl || items[0]?.url;
      return (
        <div ref={previewRoot} className="relative group/drawing overflow-hidden rounded-2xl border bg-white shadow-sm max-w-lg">
          <ShimmerImage
            dimensions={items[0]}
            src={src}
            alt="Drawing"
            className="w-full h-auto object-contain max-h-[500px] cursor-pointer"
            onClick={() => handleOpenGallery([src])}
          />
          <div className="absolute top-2 right-2 opacity-90 sm:opacity-0 sm:group-hover/drawing:opacity-100 sm:focus-within:opacity-100 transition-opacity flex gap-1 z-10">
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
              onClick={() => handleOpenGallery([src])}
              aria-label="View fullscreen"
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
              onClick={() => setMarkupImage(src)}
              disabled={!canWrite}
              aria-label="Annotate drawing"
            >
              <Edit3 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      );
    }

    // Single photo URL (legacy or direct)
    if (singlePhotoUrl) {
      return (
        <div ref={previewRoot} className="relative group/photo overflow-hidden rounded-2xl border bg-card max-w-lg">
          <ShimmerImage
            src={singlePhotoUrl}
            alt="Photo"
            className="w-full h-auto object-cover max-h-[500px] cursor-pointer"
            onClick={() => handleOpenGallery([singlePhotoUrl])}
          />
          <div className="absolute top-2 right-2 opacity-90 sm:opacity-0 sm:group-hover/photo:opacity-100 sm:focus-within:opacity-100 transition-opacity flex gap-1 z-10">
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
              onClick={() => handleOpenGallery([singlePhotoUrl])}
              aria-label="View fullscreen"
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
              onClick={() => setMarkupImage(singlePhotoUrl)}
              disabled={!canWrite}
              aria-label="Annotate photo"
            >
              <Edit3 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      );
    }

    // Uploaded photo items, legacy PHOTOS:, or previews
    const allImages = (() => {
      const itemUrls = items
        .map((i) => i.url)
        .filter((url): url is string => isSafePreviewUrl(url));
      if (itemUrls.length > 0) return itemUrls;
      if (legacyPhotosUrls.length > 0) return legacyPhotosUrls;
      return previewUrls;
    })();

    if (allImages.length === 0) {
      return null;
    }

    if (allImages.length === 1) {
      const src = allImages[0];
      return (
        <div ref={previewRoot} className="relative group/photo overflow-hidden rounded-2xl border bg-card max-w-lg">
          <ShimmerImage
            dimensions={items[0]}
            src={src}
            alt="Uploaded photo"
            className="w-full h-auto object-cover max-h-[500px] cursor-pointer"
            onClick={() => handleOpenGallery([src])}
          />
          <div className="absolute top-2 right-2 opacity-90 sm:opacity-0 sm:group-hover/photo:opacity-100 sm:focus-within:opacity-100 transition-opacity flex gap-1 z-10">
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
              onClick={() => handleOpenGallery([src])}
              aria-label="View fullscreen"
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="secondary"
              className="h-8 w-8 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
              onClick={() => setMarkupImage(src)}
              disabled={!canWrite}
              aria-label="Annotate photo"
            >
              <Edit3 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      );
    }

    // Grid for multi-photo albums
    return (
      <div className="space-y-2 max-w-xl">
        <div
          ref={previewRoot}
          className={`grid gap-1.5 rounded-2xl overflow-hidden ${
            allImages.length === 2
              ? "grid-cols-2"
              : allImages.length === 3
                ? "grid-cols-3"
                : "grid-cols-2 sm:grid-cols-3"
          }`}
        >
          {allImages.slice(0, 6).map((src, index) => {
            const isLastHidden = index === 5 && allImages.length > 6;
            const remainingCount = allImages.length - 6;

            return (
              <div
                key={index}
                className="relative aspect-square cursor-pointer overflow-hidden bg-muted group/item"
                onClick={() => handleOpenGallery(allImages, index)}
              >
                <ShimmerImage
                  src={src}
                  alt={`Photo ${index + 1}`}
                  containerClassName="w-full h-full"
                  className="w-full h-full object-cover group-hover/item:scale-105"
                />
                <div className="absolute top-1.5 right-1.5 opacity-90 sm:opacity-0 sm:group-hover/item:opacity-100 sm:focus-within:opacity-100 transition-opacity flex gap-1 z-10">
                  <Button
                    size="icon"
                    variant="secondary"
                    className="h-7 w-7 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenGallery(allImages, index);
                    }}
                    aria-label="View fullscreen"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="h-7 w-7 rounded-lg shadow bg-background/80 hover:bg-background backdrop-blur-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMarkupImage(src);
                    }}
                    disabled={!canWrite}
              aria-label="Annotate photo"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {isLastHidden && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-bold text-lg">
                    +{remainingCount}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {renderMediaContent()}

      {showGallery && (
        <GlobalImageViewer
          images={galleryImages}
          previewRoot={previewRoot}
          items={items}
          initialIndex={galleryIndex}
          isOpen={showGallery}
          onClose={() => setShowGallery(false)}
          onEdit={
            canWrite && onNewEntry
              ? (imageUrl) => {
                  setShowGallery(false);
                  setMarkupImage(imageUrl);
                }
              : undefined
          }
        />
      )}

      {markupImage && (
        <ImageMarkupEditor
          imageUrl={markupImage}
          isOpen={Boolean(markupImage)}
          onClose={() => setMarkupImage(null)}
          onSend={handleSaveMarkup}
        />
      )}
    </>
  );
}
