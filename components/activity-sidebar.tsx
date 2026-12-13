"use client";

import React, { useState, useMemo } from "react";
import { Entry } from "./entry-card";
import {
  extractNoteSlugFromEntry,
  getEntryCategory,
  isSafeLegacyMediaUrl,
  isVideoFile,
  parseLegacyPhotosText,
} from "./entries/entry-types";
import { isSafePosterDataUrl } from "@/lib/video-utils";
import {
  Search,
  SlidersHorizontal,
  Download,
  Eye,
  Paperclip,
  Film,
  Image as ImageIcon,
  File,
  Play,
  StickyNote,
  Check,
  Pen,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import NextImage from "next/image";
import { toast } from "sonner";
import { downloadFileFromUrl, triggerBlobDownload } from "@/lib/download";
import { addArchiveFiles, addArchiveText, generateArchive } from "@/lib/archive";
import { portableNoteHtml, printPortableNote } from "@/lib/portable-note";
import { formatActivityDate } from "@/lib/date-labels";
import { useClientNow } from "@/lib/hooks/use-client-now";

async function createZip() {
  const JSZip = (await import("jszip")).default;
  return new JSZip();
}

interface ActivitySidebarProps {
  entries: Entry[];
  isOpen: boolean;
  spaceSlug?: string;
}

type FilterType = "all" | "images" | "videos" | "files" | "notes";

interface MetaFileItem {
  name: string;
  size?: number;
  type?: string;
  url: string;
  poster?: string;
}

function formatDateIso(date: Date): string {
  try {
    return date.toISOString().split("T")[0];
  } catch {
    return "";
  }
}

function getItemType(entry: Entry): "image" | "video" | "file" | "note" | "unknown" {
  const category = getEntryCategory(entry);
  if (category === "media") return "image";
  if (category === "file") {
    const metaItems = getMetaItems(entry);
    if (
      metaItems.length > 0 &&
      metaItems.some((item) => isVideoFile(item.type, item.name))
    ) {
      return "video";
    }
    return "file";
  }
  if (category === "note") return "note";
  return "unknown";
}

function getMetaItems(entry: Entry): MetaFileItem[] {
  if (!Array.isArray(entry.meta?.items)) return [];
  return entry.meta.items.filter(
    (item: unknown): item is MetaFileItem =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as MetaFileItem).url === "string" &&
      (item as MetaFileItem).url.length > 0
  );
}

function extractNoteTitle(entry: Entry, fallback = "Untitled note"): string {
  if (typeof entry.meta?.title === "string" && entry.meta.title.trim()) {
    return entry.meta.title.trim();
  }
  if (entry.text?.startsWith("NOTE:")) {
    const parts = entry.text.slice("NOTE:".length).split(":");
    const legacyTitle = parts.slice(2).join(":").trim();
    if (legacyTitle) return legacyTitle;
  }
  return fallback;
}

function extractLegacyImageUrls(entry: Entry): {
  kind: "drawing" | "photo" | "photos";
  urls: string[];
} | null {
  if (entry.kind !== "text" || !entry.text) return null;
  if (entry.text.startsWith("DRAWING:")) {
    const url = entry.text.slice("DRAWING:".length).trim();
    return isSafeLegacyMediaUrl(url) ? { kind: "drawing", urls: [url] } : null;
  }
  if (entry.text.startsWith("PHOTO:")) {
    const url = entry.text.slice("PHOTO:".length).trim();
    return isSafeLegacyMediaUrl(url) ? { kind: "photo", urls: [url] } : null;
  }
  if (entry.text.startsWith("PHOTOS:")) {
    const urls = parseLegacyPhotosText(entry.text.slice("PHOTOS:".length));
    return urls.length > 0 ? { kind: "photos", urls } : null;
  }
  return null;
}

function extensionFromDataUrl(dataUrl: string, fallback = "png"): string {
  const mimeType = dataUrl.split(";")[0]?.split(":")[1]?.toLowerCase();
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return "jpg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/avif") return "avif";
  return fallback;
}

const itemRowClass =
  "group mx-2 flex items-center gap-1 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-muted focus-within:bg-muted";
const itemAnchorClass =
  "flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface SidebarItemProps {
  entry: Entry;
  spaceSlug?: string;
  onDownload: (entry: Entry) => void;
  isDownloading?: boolean;
}

function SidebarItem({
  entry,
  spaceSlug,
  onDownload,
  isDownloading,
}: SidebarItemProps) {
  const scrollToEntry = (e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById(`entry-${entry.id}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const actionRevealClass = isDownloading
    ? "opacity-100"
    : "text-muted-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100";

  const type = getItemType(entry);
  const metaItems = getMetaItems(entry);

  // Notes (both modern meta-based and legacy NOTE: text entries)
  if (type === "note") {
    const noteSlug = extractNoteSlugFromEntry(entry);
    const noteTitle = extractNoteTitle(entry, "Untitled note");
    const targetSpaceSlug =
      spaceSlug ||
      (typeof entry.meta?.space_slug === "string"
        ? entry.meta.space_slug
        : undefined);
    const noteUrl = noteSlug
      ? targetSpaceSlug
        ? `/${encodeURIComponent(targetSpaceSlug)}/${encodeURIComponent(noteSlug)}`
        : `/n/${encodeURIComponent(noteSlug)}`
      : null;

    return (
      <div className={itemRowClass}>
        <a
          href={`#entry-${entry.id}`}
          onClick={scrollToEntry}
          className={itemAnchorClass}
        >
          <div className="h-10 w-10 rounded-lg bg-background flex items-center justify-center flex-shrink-0 border border-border">
            <Pen className="h-[18px] w-[18px] text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate text-foreground">
              {noteTitle}
            </div>
            <div className="text-xs text-muted-foreground">note</div>
          </div>
        </a>
        {noteUrl && (
          <div
            className={`flex items-center gap-1 shrink-0 transition-opacity ${actionRevealClass}`}
          >
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 hover:bg-card"
              onClick={() => window.open(noteUrl, "_blank", "noopener,noreferrer")}
              title="Open note"
              aria-label={`Open note ${noteTitle}`}
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 hover:bg-card"
              disabled={isDownloading}
              onClick={() => onDownload(entry)}
              title={
                isDownloading
                  ? "Preparing print preview…"
                  : "Print / Save as PDF"
              }
              aria-label={`Print or save ${noteTitle} as PDF`}
            >
              {isDownloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        )}
      </div>
    );
  }

  // Modern uploaded media/files (including kind="file", "pdf", "image" with meta.items)
  if (metaItems.length > 0) {
    const count = metaItems.length;
    const first = metaItems[0];
    const isDrawing =
      entry.meta?.presentation === "drawing" || entry.meta?.type === "drawing";
    const isVisual = type === "image";

    if (isVisual) {
      return (
        <div className={itemRowClass}>
          <a
            href={`#entry-${entry.id}`}
            onClick={scrollToEntry}
            className={itemAnchorClass}
          >
            <div className="relative h-10 w-10 flex-shrink-0">
              {count > 1 && (
                <>
                  <div className="absolute top-0.5 left-0.5 h-9 w-9 rounded-lg bg-muted border border-border/30" />
                  <div className="absolute top-1 left-1 h-9 w-9 rounded-lg bg-muted border border-border/30" />
                </>
              )}
              <div className="relative h-10 w-10 rounded-lg overflow-hidden bg-muted border border-border/50 z-10">
                {first?.url && (
                  <NextImage
                    src={first.url}
                    alt={first.name || (isDrawing ? "Drawing" : "Photo")}
                    fill
                    unoptimized
                    sizes="40px"
                    className="object-cover"
                  />
                )}
              </div>
              {count > 1 && (
                <div className="absolute -bottom-1 -right-1 z-20 bg-primary text-primary-foreground text-[9px] font-semibold px-1.5 py-0.5 rounded-full leading-none border-2 border-background">
                  {count}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate text-foreground">
                {isDrawing
                  ? "Drawing"
                  : count > 1
                    ? `${count} photos`
                    : first?.name || "Photo"}
              </div>
              <div className="text-xs text-muted-foreground">
                {isDrawing ? "drawing" : count > 1 ? "images" : "image"}
              </div>
            </div>
          </a>
          <div
            className={`flex items-center gap-1 shrink-0 transition-opacity ${actionRevealClass}`}
          >
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 hover:bg-card"
              disabled={isDownloading}
              onClick={() => onDownload(entry)}
              title={isDownloading ? "Downloading…" : "Download"}
              aria-label={`Download ${isDrawing ? "drawing" : first?.name || "image"}`}
            >
              {isDownloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      );
    }

    if (type === "video") {
      const videoCount = metaItems.filter((item) =>
        isVideoFile(item.type, item.name),
      ).length;
      const firstVideo =
        metaItems.find((item) => isVideoFile(item.type, item.name)) || first;
      const thumbPoster = isSafePosterDataUrl(firstVideo?.poster)
        ? firstVideo.poster
        : undefined;
      const displayName =
        count > 1
          ? videoCount === count
            ? `${count} videos`
            : `${videoCount} ${videoCount === 1 ? "video" : "videos"} + ${count - videoCount} more`
          : firstVideo?.name || "Video";
      const subtitle = videoCount > 1 ? "videos" : "video";

      return (
        <div className={itemRowClass}>
          <a
            href={`#entry-${entry.id}`}
            onClick={scrollToEntry}
            className={itemAnchorClass}
          >
            <div className="relative h-10 w-10 flex-shrink-0">
              {count > 1 && (
                <>
                  <div className="absolute top-0.5 left-0.5 h-9 w-9 rounded-lg bg-muted border border-border/30" />
                  <div className="absolute top-1 left-1 h-9 w-9 rounded-lg bg-muted border border-border/30" />
                </>
              )}
              <div className="relative h-10 w-10 rounded-lg overflow-hidden bg-zinc-900 border border-border/50 flex items-center justify-center z-10">
                {thumbPoster ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={thumbPoster}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Film className="h-4 w-4 text-orange-400" />
                )}
                {thumbPoster && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <Play className="h-3.5 w-3.5 fill-white text-white drop-shadow" />
                  </div>
                )}
              </div>
              {count > 1 && (
                <div className="absolute -bottom-1 -right-1 z-20 bg-primary text-primary-foreground text-[9px] font-semibold px-1.5 py-0.5 rounded-full leading-none border-2 border-background">
                  {count}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate text-foreground">
                {displayName}
              </div>
              <div className="text-xs text-muted-foreground">{subtitle}</div>
            </div>
          </a>
          <div
            className={`flex items-center gap-1 shrink-0 transition-opacity ${actionRevealClass}`}
          >
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 hover:bg-card"
              disabled={isDownloading}
              onClick={() => onDownload(entry)}
              title={isDownloading ? "Downloading…" : "Download"}
              aria-label={`Download ${displayName}`}
            >
              {isDownloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      );
    }

    const firstName = first?.name || "file";
    const displayName = count > 1 ? "Multiple files" : firstName;
    const subtitle = count > 1 ? `${count} files` : "file";

    return (
      <div className={`${itemRowClass} relative`}>
        <a
          href={`#entry-${entry.id}`}
          onClick={scrollToEntry}
          className={itemAnchorClass}
        >
          <div className="relative h-10 w-10 flex-shrink-0">
            {count > 1 && (
              <>
                <div className="absolute top-0.5 left-0.5 h-9 w-9 rounded-lg bg-muted border border-border" />
                <div className="absolute top-1 left-1 h-9 w-9 rounded-lg bg-muted border border-border" />
              </>
            )}
            <div className="relative h-10 w-10 rounded-lg bg-background flex items-center justify-center border border-border z-10">
              <File className="h-[18px] w-[18px] text-muted-foreground" />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate text-foreground">
              {displayName}
            </div>
            <div className="text-xs text-muted-foreground">{subtitle}</div>
          </div>
        </a>
        <div
          className={`flex items-center gap-1 shrink-0 transition-opacity ${actionRevealClass}`}
        >
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 hover:bg-card"
            disabled={isDownloading}
            onClick={() => onDownload(entry)}
            title={isDownloading ? "Downloading…" : "Download"}
            aria-label={`Download ${displayName}`}
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>
    );
  }

  // Legacy text-encoded image entries (PHOTO:, PHOTOS:, DRAWING:)
  const legacyImages = extractLegacyImageUrls(entry);
  if (legacyImages) {
    const count = legacyImages.urls.length;
    const first = legacyImages.urls[0];
    const label =
      legacyImages.kind === "drawing"
        ? "Drawing"
        : count === 1
          ? "Photo"
          : `${count} images`;
    const sublabel = count === 1 ? "image" : "images";

    return (
      <div className={itemRowClass}>
        <a
          href={`#entry-${entry.id}`}
          onClick={scrollToEntry}
          className={itemAnchorClass}
        >
          <div className="relative h-10 w-10 flex-shrink-0">
            {count > 1 && (
              <>
                <div className="absolute top-0.5 left-0.5 h-9 w-9 rounded-lg bg-muted border border-border/30" />
                <div className="absolute top-1 left-1 h-9 w-9 rounded-lg bg-muted border border-border/30" />
              </>
            )}
            <div className="relative h-10 w-10 rounded-lg overflow-hidden bg-muted border border-border/50 z-10">
              {first && (
                <NextImage
                  src={first}
                  alt={label}
                  fill
                  unoptimized
                  sizes="40px"
                  className="object-cover"
                />
              )}
            </div>
            {count > 1 && (
              <div className="absolute -bottom-1 -right-1 z-20 bg-primary text-primary-foreground text-[9px] font-semibold px-1.5 py-0.5 rounded-full leading-none border-2 border-background">
                {count}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate text-foreground">
              {label}
            </div>
            <div className="text-xs text-muted-foreground">{sublabel}</div>
          </div>
        </a>
        <div
          className={`flex items-center gap-1 shrink-0 transition-opacity ${actionRevealClass}`}
        >
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 hover:bg-card"
            disabled={isDownloading}
            onClick={() => onDownload(entry)}
            title={isDownloading ? "Downloading…" : "Download"}
            aria-label={`Download ${label}`}
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>
    );
  }

  return null;
}

export function ActivitySidebar({
  entries,
  isOpen,
  spaceSlug,
}: ActivitySidebarProps) {
  const clientNow = useClientNow(60_000);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [filterOpen, setFilterOpen] = useState(false);

  const search = React.useDeferredValue(searchQuery.trim().toLowerCase());
  const indexed = useMemo(() => entries.flatMap(entry => {
    const type = getItemType(entry);
    if (type === "unknown") return [];
    const terms: string[] = [];
    if (type === "note") {
      terms.push(extractNoteTitle(entry, "note").toLowerCase());
    } else {
      const files = getMetaItems(entry);
      if (files.length) {
        for (const file of files) terms.push((file.name || "").toLowerCase());
        if (type === "video") terms.push("video videos clip");
        if (type === "image") {
          const drawing = entry.meta?.presentation === "drawing" || entry.meta?.type === "drawing";
          terms.push(drawing ? "drawing image" : "photo image");
        }
      } else {
        const legacy = extractLegacyImageUrls(entry);
        if (legacy) terms.push(legacy.kind === "drawing" ? "drawing image" : "photo image");
      }
    }
    return [{ entry, filter: type + "s", terms, time: Date.parse(entry.created_at) || 0 }];
  }).sort((a, b) => b.time - a.time), [entries]);

  const dated = useMemo(() => indexed.map(item => ({
    ...item, date: formatActivityDate(item.entry.created_at, clientNow),
  })), [indexed, clientNow]);

  const groupedItems = useMemo(() => {
    const groups: Record<string, Entry[]> = {};
    for (const item of dated) {
      if (activeFilter !== "all" && activeFilter !== item.filter) continue;
      if (search && !item.terms.some(term => term.includes(search))) continue;
      (groups[item.date] ??= []).push(item.entry);
    }
    return groups;
  }, [dated, activeFilter, search]);

  const [downloadingEntryId, setDownloadingEntryId] = useState<string | null>(
    null
  );
  const [downloadingDateGroup, setDownloadingDateGroup] = useState<
    string | null
  >(null);

  const handleDownload = async (entry: Entry) => {
    if (downloadingEntryId) return;
    setDownloadingEntryId(entry.id);
    let toastId: string | number | undefined;
    const controller = new AbortController();
    const cancelAction = { label: "Cancel", onClick: () => controller.abort() };

    try {
      const type = getItemType(entry);
      const metaItems = getMetaItems(entry);

      if (metaItems.length > 0) {
        if (metaItems.length === 1) {
          const single = metaItems[0];
          const label =
            single.name ||
            (type === "image" ? "photo.png" : type === "video" ? "video.mp4" : "file");
          toastId = toast.loading(`Preparing "${label}" for download...`);
          await downloadFileFromUrl(single.url, label);
          toast.success(`Download started for "${label}"`, { id: toastId });
        } else {
          const noun =
            type === "image" ? "photos" : type === "video" ? "videos" : "files";
          toastId = toast.loading(
            `Preparing ZIP for ${metaItems.length} ${noun}...`,
            { action: cancelAction }
          );
          const zip = await createZip();
          await addArchiveFiles(
            zip,
            metaItems.map((item, idx) => ({
              url: item.url,
              name: item.name || `file-${idx + 1}`,
            })),
            {
              signal: controller.signal,
              onProgress: (done, total) =>
                toast.loading(`Preparing ZIP: ${done}/${total}`, {
                  id: toastId,
                  action: cancelAction,
                }),
            }
          );
          const zipBlob = await generateArchive(zip, {
            signal: controller.signal,
          });
          triggerBlobDownload(
            zipBlob,
            `${noun}-${entry.id}.zip`
          );
          toast.success("ZIP download started", { id: toastId });
        }
        return;
      }

      const legacyImages = extractLegacyImageUrls(entry);
      if (legacyImages) {
        if (legacyImages.urls.length === 1) {
          const url = legacyImages.urls[0];
          const fallbackExt = legacyImages.kind === "drawing" ? "png" : "jpg";
          const ext = url.startsWith("data:")
            ? extensionFromDataUrl(url, fallbackExt)
            : fallbackExt;
          toastId = toast.loading(
            `Preparing ${legacyImages.kind === "drawing" ? "drawing" : "photo"} download...`
          );
          await downloadFileFromUrl(
            url,
            `${legacyImages.kind === "drawing" ? "drawing" : "photo"}-${entry.id}.${ext}`
          );
          toast.success("Download started", { id: toastId });
        } else {
          toastId = toast.loading(
            `Preparing ZIP for ${legacyImages.urls.length} photos...`,
            { action: cancelAction }
          );
          const zip = await createZip();
          const remoteUrls: { url: string; name: string }[] = [];
          legacyImages.urls.forEach((url, index) => {
            if (url.startsWith("data:image/")) {
              const base64Data = url.split(",")[1];
              if (base64Data) {
                zip.file(
                  `photo-${index + 1}.${extensionFromDataUrl(url, "jpg")}`,
                  base64Data,
                  { base64: true }
                );
              }
            } else {
              remoteUrls.push({ url, name: `photo-${index + 1}.jpg` });
            }
          });
          if (remoteUrls.length > 0) {
            await addArchiveFiles(zip, remoteUrls, {
              signal: controller.signal,
              onProgress: (done, total) =>
                toast.loading(`Preparing ZIP: ${done}/${total} photos`, {
                  id: toastId,
                  action: cancelAction,
                }),
            });
          }
          const content = await generateArchive(zip, {
            signal: controller.signal,
          });
          triggerBlobDownload(content, `photos-${entry.id}.zip`);
          toast.success("ZIP download started", { id: toastId });
        }
        return;
      }

      if (type === "note") {
        const noteSlug = extractNoteSlugFromEntry(entry);
        if (!noteSlug) throw new Error("Invalid note link");
        const noteTitle = extractNoteTitle(entry, "Untitled Note");

        toastId = toast.loading(`Preparing "${noteTitle}" for print…`, {
          action: cancelAction,
        });
        const res = await fetch(`/api/notes/${encodeURIComponent(noteSlug)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Failed to fetch note");
        const note = await res.json();
        if (note.is_locked && !note.is_owner) {
          throw new Error("This note is private.");
        }
        await printPortableNote(note.title || noteTitle, note.content || "");
        toast.success("Choose Save as PDF in the print dialog", {
          id: toastId,
        });
      }
    } catch (error) {
      if (controller.signal.aborted) {
        if (toastId) toast.message("Download cancelled", { id: toastId });
      } else {
        const message =
          error instanceof Error
            ? error.message
            : "Download failed. Please try again.";
        if (toastId) toast.error(message, { id: toastId });
        else toast.error(message);
      }
    } finally {
      setDownloadingEntryId(null);
    }
  };

  const handleDownloadAll = async (
    dateGroup: string,
    groupEntries: Entry[]
  ) => {
    if (downloadingDateGroup) return;
    setDownloadingDateGroup(dateGroup);
    const controller = new AbortController();
    const cancelAction = { label: "Cancel", onClick: () => controller.abort() };
    const toastId = toast.loading(
      `Preparing ZIP archive for ${groupEntries.length} items...`,
      { action: cancelAction }
    );
    try {
      const zip = await createZip();

      const remoteFiles: { url: string; name: string }[] = [];
      for (const entry of groupEntries) {
        const type = getItemType(entry);
        const metaItems = getMetaItems(entry);
        if (metaItems.length > 0) {
          const folder =
            type === "image" ? "images" : type === "video" ? "videos" : "files";
          for (const item of metaItems) {
            remoteFiles.push({
              url: item.url,
              name: `${folder}/${item.name || `file-${entry.id}`}`,
            });
          }
          continue;
        }
        const legacyImages = extractLegacyImageUrls(entry);
        if (legacyImages) {
          legacyImages.urls.forEach((url, index) => {
            if (!url.startsWith("data:")) {
              const prefix =
                legacyImages.kind === "drawing" ? "drawing" : "photo";
              remoteFiles.push({
                url,
                name: `images/${prefix}-${entry.id}-${index + 1}.jpg`,
              });
            }
          });
        }
      }

      if (remoteFiles.length > 0) {
        await addArchiveFiles(zip, remoteFiles, {
          signal: controller.signal,
          onProgress: (done, total) =>
            toast.loading(`Preparing ZIP: ${done}/${total} files`, {
              id: toastId,
              action: cancelAction,
            }),
        });
      }

      for (const entry of groupEntries) {
        controller.signal.throwIfAborted();
        if (getMetaItems(entry).length > 0) continue;

        const legacyImages = extractLegacyImageUrls(entry);
        if (legacyImages) {
          legacyImages.urls.forEach((url, index) => {
            if (!url.startsWith("data:image/")) return;
            const base64Data = url.split(",")[1];
            if (!base64Data) return;
            const prefix =
              legacyImages.kind === "drawing" ? "drawing" : "photo";
            const ext = extensionFromDataUrl(
              url,
              legacyImages.kind === "drawing" ? "png" : "jpg"
            );
            const suffix = legacyImages.urls.length > 1 ? `-${index + 1}` : "";
            zip.file(`images/${prefix}-${entry.id}${suffix}.${ext}`, base64Data, {
              base64: true,
            });
          });
          continue;
        }

        if (getItemType(entry) === "note") {
          const noteSlug = extractNoteSlugFromEntry(entry);
          if (!noteSlug) {
            throw new Error("A note link is invalid. No partial ZIP was downloaded.");
          }
          const noteTitle = extractNoteTitle(entry, "Untitled Note");
          const res = await fetch(
            `/api/notes/${encodeURIComponent(noteSlug)}`,
            { signal: controller.signal }
          );
          if (!res.ok) {
            throw new Error("A note is unavailable. No partial ZIP was downloaded.");
          }
          const note = await res.json();
          if (note.is_locked && !note.is_owner) {
            throw new Error("A note is private. No partial ZIP was downloaded.");
          }
          const html = await portableNoteHtml(
            note.title || noteTitle,
            note.content || "",
            controller.signal
          );
          const safeName =
            (note.title || noteTitle)
              .replace(/[\x00-\x1f/\\:*?"<>|]/g, "_")
              .slice(0, 120) || "note";
          let filename = `notes/${safeName}.html`;
          let suffix = 1;
          while (zip.files[filename]) {
            filename = `notes/${safeName} (${suffix++}).html`;
          }
          addArchiveText(zip, filename, html);
          zip.file(
            "README.txt",
            "Notes are portable HTML with embedded images. Open a note in a browser and choose Print / Save as PDF. Files retain their original formats. Keep this export before your room expires."
          );
        }
      }

      const content = await generateArchive(zip, { signal: controller.signal });
      triggerBlobDownload(
        content,
        `woff-files-${formatDateIso(new Date())}.zip`
      );
      toast.success("ZIP download started", { id: toastId });
    } catch (error) {
      if (controller.signal.aborted) {
        toast.message("ZIP cancelled", { id: toastId });
      } else {
        toast.error(
          error instanceof Error
            ? error.message
            : "Failed to generate ZIP archive",
          { id: toastId }
        );
      }
    } finally {
      setDownloadingDateGroup(null);
    }
  };

  const filterOptions: {
    value: FilterType;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { value: "all", label: "All", icon: null },
    {
      value: "images",
      label: "Images",
      icon: <ImageIcon className="h-4 w-4" />,
    },
    {
      value: "videos",
      label: "Videos",
      icon: <Film className="h-4 w-4" />,
    },
    { value: "files", label: "Files", icon: <File className="h-4 w-4" /> },
    {
      value: "notes",
      label: "Notes",
      icon: <StickyNote className="h-4 w-4" />,
    },
  ];

  if (!isOpen) {
    return null;
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full overflow-hidden bg-transparent">
      <div className="px-4 pb-2 pt-1">
        <h2 className="mb-3 flex items-center justify-between text-[13px] font-semibold tracking-tight">
          Shared items
          {indexed.length > 0 && <span className="font-normal tabular-nums text-muted-foreground">{indexed.length}</span>}
        </h2>
        <div className="flex items-center overflow-hidden rounded-[10px] border border-border bg-background/80 focus-within:border-orange-500/70 focus-within:ring-2 focus-within:ring-orange-500/10">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="text"
              placeholder="Search items"
              aria-label="Search shared items"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 rounded-none border-0 bg-transparent pl-9 pr-2 text-base shadow-none placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0 md:h-9 md:text-[13px]"
            />
          </div>
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Filter shared items"
                title="Filter shared items"
                className={`size-11 shrink-0 rounded-none hover:bg-muted md:size-9 ${
                  activeFilter !== "all" ? "bg-orange-500/10 text-orange-800 dark:text-orange-300" : "text-muted-foreground"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-40 p-1" align="end">
              {filterOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setActiveFilter(option.value);
                    setFilterOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    activeFilter === option.value ? "bg-accent" : ""
                  }`}
                >
                  {option.icon}
                  <span className="flex-1 text-left">{option.label}</span>
                  {activeFilter === option.value && (
                    <Check className="h-4 w-4 text-primary" />
                  )}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto min-h-0 hover-scrollbar">
        {Object.keys(groupedItems).length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center px-4 py-6 text-center">
            {searchQuery || activeFilter !== "all" ? (
              <>
                <p className="text-sm font-medium">No matching items</p>
                <button
                  className="mt-1 min-h-11 rounded px-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground md:min-h-8"
                  onClick={() => { setSearchQuery(""); setActiveFilter("all"); }}
                  type="button"
                >
                  Clear search and filters
                </button>
              </>
            ) : (
              <>
                <div aria-hidden className="relative mb-4 h-12 w-14">
                  <div className="absolute inset-y-1 left-1 w-9 -rotate-[14deg] rounded-md border border-border bg-muted" />
                  <div className="absolute inset-y-0 right-1 flex w-10 rotate-[9deg] flex-col gap-1.5 rounded-md border border-border bg-card px-2 pt-4 shadow-sm">
                    <Paperclip className="absolute -top-1.5 right-1 size-4 -rotate-45 text-orange-500" />
                    <span className="h-px bg-foreground/25" />
                    <span className="h-px bg-foreground/25" />
                    <span className="h-px w-2/3 bg-foreground/25" />
                  </div>
                </div>
                <p className="max-w-[160px] text-[13px] leading-5 text-muted-foreground">
                  Files, media and notes will appear here.
                </p>
              </>
            )}
          </div>
        ) : (
          Object.entries(groupedItems).map(([dateGroup, groupEntries]) => (
            <div
              key={dateGroup}
              className="py-2 border-b border-border last:border-0"
            >
              {/* Date header */}
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-xs font-semibold text-foreground">
                  {dateGroup}
                </span>
                {groupEntries.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDownloadAll(dateGroup, groupEntries)}
                    disabled={Boolean(downloadingDateGroup)}
                    className="h-7 p-0 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:bg-transparent hover:underline underline-offset-4 disabled:opacity-60"
                  >
                    {downloadingDateGroup === dateGroup ? (
                      <>
                        <Loader2 className="h-2.5 w-2.5 animate-spin text-primary" />
                        <span className="text-primary font-medium">
                          Zipping…
                        </span>
                      </>
                    ) : (
                      "Download all"
                    )}
                  </Button>
                )}
              </div>
              {/* Items */}
              <div className="space-y-0.5">
                {groupEntries.map((entry) => (
                  <SidebarItem
                    key={entry.id}
                    entry={entry}
                    spaceSlug={spaceSlug}
                    onDownload={handleDownload}
                    isDownloading={downloadingEntryId === entry.id}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
