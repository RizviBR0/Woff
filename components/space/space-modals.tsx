"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Link2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteSpace, recoverSpace, recordRoomEvent, type Space } from "@/lib/actions";
import {
  readBrowserValue,
  rememberSpaceOwnership,
  removeBrowserValue,
} from "@/lib/space-recovery";

interface SpaceModalsProps {
  space: Space;
  shareModalOpen: boolean;
  setShareModalOpen: (open: boolean) => void;
  shareUrl: string;
  sharingControls: ReactNode;
  settingsContent: ReactNode;
  deleteDialogOpen: boolean;
  setDeleteDialogOpen: (open: boolean) => void;
  recoveryDialogOpen: boolean;
  setRecoveryDialogOpen: (open: boolean) => void;
  mobileSettingsOpen?: boolean;
  setMobileSettingsOpen?: (open: boolean) => void;
}

export function SpaceModals({
  space,
  shareModalOpen,
  setShareModalOpen,
  shareUrl,
  sharingControls,
  settingsContent,
  deleteDialogOpen,
  setDeleteDialogOpen,
  recoveryDialogOpen,
  setRecoveryDialogOpen,
  mobileSettingsOpen,
  setMobileSettingsOpen,
}: SpaceModalsProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState("");
  const [isRecovering, setIsRecovering] = useState(false);
  const shareDialogRef = useRef<HTMLDivElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);

  useEffect(() => { setCopied(false); }, [shareUrl, shareModalOpen]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      void recordRoomEvent(space.id, "share_initiated");
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
    } catch {
      linkInput.current?.select();
      toast.error("Copy the selected invitation link manually.");
    }
  };

  const handleDeleteSpace = async () => {
    setIsDeleting(true);
    try {
      await deleteSpace(space.id);
      if (readBrowserValue("last_created_space") === space.slug) {
        removeBrowserValue("last_created_space");
      }
      if (readBrowserValue("last_room") === space.slug) {
        removeBrowserValue("last_room");
      }
      for (const prefix of [
        "woff_recovery_",
        "woff_recovery_room_",
        "woff_recovery_owner_",
        "woff_invite_",
        "woff_invite_room_",
        "woff_invite_version_",
      ]) {
        removeBrowserValue(`${prefix}${space.slug}`);
      }
      toast.success("Space deleted");
      router.push("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete space");
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  const handleRecover = async () => {
    if (![20, 32].includes(recoveryKey.length) || isRecovering) return;
    setIsRecovering(true);
    try {
      const recovered = await recoverSpace(space.slug, recoveryKey);
      if (!recovered) {
        toast.error("That recovery key is not valid");
        return;
      }
      rememberSpaceOwnership({ ...recovered.space, recovery_key: recovered.recovery_key });
      removeBrowserValue(`woff_invite_${space.slug}`);
      toast.success("Ownership recovered");
      setRecoveryDialogOpen(false);
      if (window.location.pathname === `/${space.slug}`) router.refresh(); else router.replace(`/${space.slug}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Recovery failed");
    } finally {
      setIsRecovering(false);
    }
  };

  return (
    <>
      {/* Share & QR Code Modal */}
      <Dialog open={shareModalOpen} onOpenChange={setShareModalOpen}>
        <DialogContent ref={shareDialogRef} tabIndex={-1}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            shareDialogRef.current?.focus({ preventScroll: true });
          }}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] min-w-0 max-w-[488px] flex-col gap-0 overflow-hidden rounded-[22px] bg-card p-0 text-card-foreground shadow-2xl outline-none [&>button:last-child]:right-3 [&>button:last-child]:top-3 [&>button:last-child]:grid [&>button:last-child]:size-10 [&>button:last-child]:place-items-center [&>button:last-child]:rounded-xl [&>button:last-child]:hover:bg-muted sm:[&>button:last-child]:right-4 sm:[&>button:last-child]:top-4">
          <DialogHeader className="shrink-0 px-5 pb-4 pt-5 text-left sm:px-6 sm:pb-5 sm:pt-6">
            <DialogTitle className="text-xl font-semibold tracking-tight">Share room</DialogTitle>
            <DialogDescription className="sr-only">
              Copy the invitation link or scan the QR code to join this room.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-2 sm:px-6">
            <div className="flex items-center gap-2 py-1">
              <div className="relative min-w-0 flex-1">
                <Link2 aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="space-share-link"
                  aria-label="Invitation link"
                  ref={linkInput}
                  readOnly
                  value={shareUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-11 min-w-0 truncate rounded-xl bg-muted/60 pl-9 text-[13px] shadow-none focus:text-clip"
                />
              </div>
              <Button
                variant="primary"
                type="button"
                onClick={handleCopyLink}
                className="h-11 w-[108px] shrink-0 gap-2 px-2 text-[13px] sm:w-[120px] sm:text-sm"
                aria-live="polite"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
            {sharingControls}
          </div>
        </DialogContent>
      </Dialog>

      {/* Owner Recovery Dialog */}
      <Dialog open={recoveryDialogOpen} onOpenChange={setRecoveryDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-orange-500" />
              Recover space ownership
            </DialogTitle>
            <DialogDescription>
              Enter your saved recovery key to restore creator controls. A successful recovery replaces the key. It cannot restore expired or deleted content.
            </DialogDescription>
          </DialogHeader>
          <label htmlFor="room-recovery-key" className="sr-only">Recovery key</label>
          <Input
            id="room-recovery-key"
            value={recoveryKey}
            onChange={(e) =>
              setRecoveryKey(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-F0-9]/g, "")
                  .slice(0, 32),
              )
            }
            placeholder="Recovery key"
            className="font-mono uppercase tracking-wider"
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRecoveryDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={![20, 32].includes(recoveryKey.length) || isRecovering}
              onClick={handleRecover}
              className="bg-[#ff5a00] hover:bg-[#e04f00] text-white"
            >
              {isRecovering && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Recover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Space Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!isDeleting) setDeleteDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold">
                  Delete room
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  This action cannot be undone
                </p>
              </div>
            </div>
            <DialogDescription className="text-sm text-foreground/80 pt-2 leading-relaxed">
              Access ends immediately. Woff then permanently deletes the room’s files, images, and notes.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0 mt-4">
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={isDeleting}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteSpace}
              disabled={isDeleting}
              className="rounded-xl font-semibold"
            >
              {isDeleting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              {isDeleting ? "Deleting…" : "Delete room"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mobile Settings Dialog */}
      {mobileSettingsOpen !== undefined && setMobileSettingsOpen && (
        <Dialog open={mobileSettingsOpen} onOpenChange={setMobileSettingsOpen}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:max-w-sm">
            <DialogHeader className="sr-only">
              <DialogTitle>Settings</DialogTitle>
              <DialogDescription>
                Space settings and preferences
              </DialogDescription>
            </DialogHeader>

            {settingsContent}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
