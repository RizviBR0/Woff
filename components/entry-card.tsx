"use client";

import { memo, useRef, useSyncExternalStore } from "react";
import { Files, Images, PencilLine } from "lucide-react";
import type { StartTransfer, Transfer } from "@/lib/room-transfers";
import styles from "./entries/transfer.module.css";
import { displayNameForDevice } from "@/lib/display-name";
import {
  AVATAR_COLORS,
  getAvatarColorIndex,
  getEntryCategory,
  type Entry,
} from "./entries/entry-types";
import { TextEntry } from "./entries/text-entry";
import { NoteEntryCard } from "./entries/note-entry-card";
import { MediaEntryCard } from "./entries/media-entry-card";
import { FileEntryCard } from "./entries/file-entry-card";
import { EntryContextMenu } from "./entries/entry-context-menu";
import { LocalDateTime } from "./local-date-time";

export type { Entry } from "./entries/entry-types";

interface EntryCardProps {
  entry: Entry;
  spaceSlug?: string;
  currentDeviceId?: string | null;
  onDelete?: (entryId: string) => void;
  onUpdate?: (entryId: string, updates: Partial<Entry>) => void;
  onReplace?: (placeholderId: string, realEntry: Entry) => void;
  onNewEntry?: (entry: Entry) => void;
  startTransfer?: StartTransfer;
  canWrite?: boolean;
}

function UploadProgress({ source }: { source: NonNullable<Entry["progressSource"]> }) {
  const value = useSyncExternalStore(source.subscribe, source.read, source.read);
  if (!value) return null;
  return <div className="w-24 h-1.5 overflow-hidden rounded-full bg-muted">
    <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${value}%` }} />
  </div>;
}

function IncomingTransfer({ transfer, sender }: { transfer: Transfer; sender: string }) {
  const { count, presentation } = transfer;
  const Icon = presentation === "drawing" ? PencilLine : presentation === "photos" ? Images : Files;
  const kind = presentation === "photos" ? "photo" : presentation === "drawing" ? "drawing" : "file";
  const item = count === 1 ? `a ${kind}` : `${count} ${kind}s`;
  return (
    <div className={styles.pending} role="status">
      <span className={styles.icon}><Icon size={19} aria-hidden /></span>
      <div className={styles.details}>
        <span className="sr-only">{sender} is sending {item}</span>
        <span aria-hidden>Sending {item}…</span>
        <span className={styles.lines} aria-hidden />
      </div>
    </div>
  );
}

export const EntryCard = memo(function EntryCard({
  entry,
  spaceSlug,
  currentDeviceId = null,
  onDelete,
  onUpdate,
  onReplace,
  onNewEntry,
  startTransfer,
  canWrite = true,
}: EntryCardProps) {
  const isMine =
    Boolean(entry.created_by_device_id) &&
    Boolean(currentDeviceId) &&
    entry.created_by_device_id === currentDeviceId;

  const category = getEntryCategory(entry);
  const startedAsTransfer = useRef(Boolean(entry.incoming));

  const nameLabel = isMine
    ? "You"
    : displayNameForDevice(entry.created_by_device_id || entry.id);

  const colorIndex = getAvatarColorIndex(
    entry.created_by_device_id || entry.id,
  );

  const firstLetter = nameLabel.charAt(0).toUpperCase();

  // Loading overlay for optimistic UI
  const isUploading = Boolean(entry.isLoading && !entry.isError);
  const loadingOverlay = entry.id.startsWith("placeholder-") ? (
    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-background/70 backdrop-blur-[2px] transition-all">
      <div className="flex flex-col items-center gap-2 p-3 text-center">
        {isUploading ? (
          <div className="h-7 w-7 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
        ) : (
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-destructive/10 text-destructive font-bold text-sm">
            !
          </div>
        )}
        {entry.uploadMessage && (
          <span
            className={`text-xs font-medium ${
              isUploading ? "text-muted-foreground" : "text-destructive"
            }`}
          >
            {entry.uploadMessage}
          </span>
        )}
        {isUploading && entry.progressSource && <UploadProgress source={entry.progressSource} />}
      </div>
    </div>
  ) : null;

  return (
    <div
      id={`entry-${entry.id}`}
      className={`group relative flex w-full gap-3 p-3 sm:p-4 rounded-2xl transition-colors hover:bg-muted/30 ${
        isMine ? "bg-muted/15" : "bg-transparent"
      }`}
    >
      {loadingOverlay}

      {/* Avatar */}
      <div
        className={`flex h-9 w-9 shrink-0 select-none items-center justify-center rounded-full font-bold text-xs text-white shadow-sm ${
          isMine ? "bg-blue-600" : AVATAR_COLORS[colorIndex]
        }`}
        aria-hidden="true"
      >
        {firstLetter}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 space-y-1.5">
        {/* Header: Sender Name & Timestamp & Context Actions */}
        <div className="flex min-h-7 items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xs font-semibold truncate text-foreground">
              {nameLabel}
            </span>
            {!entry.incoming && <LocalDateTime value={entry.created_at} mode="time" className="text-[10px] text-muted-foreground shrink-0" />}
          </div>

          {!entry.incoming && <EntryContextMenu
            entry={entry}
            isMine={isMine && canWrite}
            onDelete={onDelete}
          />}
        </div>

        {/* Dynamic Entry Content Subcomponent */}
        {entry.incoming ? (
          <IncomingTransfer transfer={entry.incoming} sender={nameLabel} />
        ) : (
          <div className={startedAsTransfer.current ? styles.arrived : "pt-0.5"}>
            {category === "note" && (
              <NoteEntryCard
                entry={entry}
                currentDeviceId={currentDeviceId}
                spaceSlug={spaceSlug}
              />
            )}
            {category === "media" && (
              <MediaEntryCard entry={entry} startTransfer={startTransfer} onNewEntry={canWrite ? onNewEntry : undefined} canWrite={canWrite} />
            )}
            {category === "file" && (
              <FileEntryCard entry={entry} spaceSlug={spaceSlug} canWrite={canWrite} />
            )}
            {category === "text" && (
              <TextEntry
                entry={entry}
                isMine={isMine && canWrite}
                onUpdate={onUpdate}
                onReplace={onReplace}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
});
