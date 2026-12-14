"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Link2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { recordRoomEvent, type Space } from "@/lib/actions";
import { isLegacyRoomSlug } from "@/lib/room-slug";
import { Button } from "@/components/ui/button";
import { PaperPlane } from "@/components/paper-plane";
import { RoomQr } from "./room-qr";
import styles from "./room-sharing.module.css";

interface RoomInvitationProps {
  space: Space;
  shareUrl: string;
  codeOpen: boolean;
  isCreator: boolean;
  editing: boolean;
  busy: boolean;
  onEdit: () => void;
}

export function RoomInvitation({
  space, shareUrl, codeOpen, isCreator, editing, busy, onEdit,
}: RoomInvitationProps) {
  const [copied, setCopied] = useState<"link" | "code" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const customUrl = !isLegacyRoomSlug(space.slug);
  const label = customUrl ? "Room address" : "Room code";

  useEffect(() => {
    setCopied(null);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [shareUrl, space.slug, codeOpen]);

  async function copy(kind: "link" | "code") {
    try {
      await navigator.clipboard.writeText(kind === "link" ? shareUrl : space.slug);
      setCopied(kind);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 2000);
      if (kind === "link") void recordRoomEvent(space.id, "share_initiated");
    } catch {
      if (kind === "link") {
        input.current?.select();
        toast.error("Copy the selected invitation link manually.");
      } else {
        toast.error(customUrl ? "Unable to copy the address." : "Unable to copy the code.");
      }
    }
  }

  return (
    <section aria-label="Invitation">
      <div className={styles.ticket}>
        <div className={styles.stub}>
          {!customUrl && (
            <div className={styles.flight} aria-hidden>
              <svg viewBox="0 0 88 74" fill="none">
                <path d="M2 71C5 47 52 58 42 33C33 16 16 41 37 42C56 44 75 25 84 4"
                  stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="3 5" />
              </svg>
              <div className={styles.plane}><PaperPlane /></div>
            </div>
          )}
          <h3 className={styles.label}>
            {label}
            {!codeOpen && <span className="ml-2 font-normal">Off</span>}
          </h3>
          <button type="button" className={styles.copyCode}
            disabled={!codeOpen}
            onClick={() => void copy("code")}
            aria-label={customUrl ? "Copy room address" : "Copy room code"}
            aria-describedby="share-room-address"
          >
            <span id="share-room-address" dir="ltr" className={customUrl ? styles.slug : styles.digits}>{space.slug}</span>
            <span className={styles.copyIcon} aria-hidden>
              {copied === "code" ? <Check size={16} className="text-emerald-700 dark:text-emerald-400" /> : <Copy size={16} />}
            </span>
          </button>
          <span className="sr-only" role="status">{copied === "code" ? label + " copied" : ""}</span>
          {isCreator && (
            <button
              type="button"
              onClick={onEdit}
              disabled={busy}
              aria-expanded={editing}
              aria-controls={editing ? "room-code-editor" : undefined}
              className={styles.change}
            >
              {editing ? <X size={14} aria-hidden /> : <RefreshCw size={13} aria-hidden />}
              {editing ? "Cancel" : space.can_customize_identity && !customUrl ? "Change code" : "New code"}
            </button>
          )}
        </div>
        <div className={styles.qr}>
          <RoomQr key={shareUrl} url={shareUrl} />
        </div>
      </div>
      <div className={styles.linkRow}>
        <label className={styles.link}>
          <Link2 size={16} aria-hidden />
          <input id="space-share-link" aria-label="Invitation link" type="text" dir="ltr"
            ref={input} readOnly value={shareUrl} title={shareUrl}
            onFocus={event => event.currentTarget.select()}
            onClick={event => event.currentTarget.select()}
          />
        </label>
        <Button
          variant="primary"
          type="button"
          onClick={() => void copy("link")}
          className="h-11 w-[104px] shrink-0 gap-2 px-2 text-[13px] sm:w-[120px] sm:text-sm"
          aria-live="polite"
        >
          {copied === "link" ? <Check size={16} /> : <Copy size={16} />}
          {copied === "link" ? "Copied" : "Copy link"}
        </Button>
      </div>
    </section>
  );
}
