"use client";

import {
  forwardRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useId,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { transferKey } from "@/lib/room-transfers";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Copy,
  Check,
  Share,
  Settings,
  X,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  QrCode,
  ClipboardPaste,
  ArrowDown,
  KeyRound,
  Trash2,
  Clock3,
  ChevronDown,
} from "lucide-react";
import dynamic from "next/dynamic";

import { toast } from "sonner";
import { type RoomDeliveryMode, type Space, recoverSpace, createRoomInvitation, setRoomAccess, rotateRoomCode, recordRoomEvent, rotateRoomRecoveryKey } from "@/lib/actions";
import { roomSharePath } from "@/lib/room-links";
import { roomDisplayName, roomPageTitle } from "@/lib/room-title";
import { isLegacyRoomSlug } from "@/lib/room-slug";
import { updateHandoffRoom, updateRoomIdentity } from "@/lib/dashboard-actions";
import { rememberSpaceOwnership, rememberSpaceInvitation, migrateRoomBrowserState, readSpaceInvitation, readSpaceRecoveryKey, removeBrowserValue } from "@/lib/space-recovery";
import { roomExpiryTimestamp } from "@/lib/utils";
import { Composer } from "./composer";
import { PaperPlane } from "./paper-plane";
import { EntryCard, type Entry } from "./entry-card";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { useSpaceSound } from "@/lib/hooks/use-space-sound";
import { useSpaceRealtime } from "@/lib/hooks/use-space-realtime";
import { SpaceModals } from "@/components/space/space-modals";
import { useClientNow } from "@/lib/hooks/use-client-now";
import styles from "./room.module.css";

const RoomSharingControls = dynamic(
  () => import("./space/room-sharing-controls").then(module => module.RoomSharingControls),
  { loading: () => <div role="status" className="flex min-h-56 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="motion-safe:animate-spin" />Loading invitation…</div> },
);
function warmSharingControls() {
  void import("./space/room-sharing-controls").catch(() => undefined);
}
const UnreadDivider = dynamic(() => import("./space/unread-divider"));

const ActivitySidebar = dynamic(
  () => import("./activity-sidebar").then((module) => module.ActivitySidebar),
  { ssr: false },
);

interface SpaceContainerProps {
  space: Space;
  initialEntries: Entry[];
  currentDeviceId?: string | null;
  currentDisplayName: string;
}

interface SidebarButtonProps
  extends Omit<React.ComponentPropsWithoutRef<typeof Button>, "children"> {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  expanded: boolean;
  active?: boolean;
  badge?: React.ReactNode;
}

const SidebarButton = forwardRef<HTMLButtonElement, SidebarButtonProps>(
  function SidebarButton(
    { icon: Icon, label, expanded, active, className, badge, ...props },
    ref,
  ) {
    return (
      <TooltipProvider delayDuration={100}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={ref}
              type="button"
              variant="ghost"
              aria-label={label}
              {...props}
              className={`
                h-auto group relative flex items-center gap-3 w-full rounded-lg transition-colors
                ${expanded ? "px-3 py-2.5 justify-start" : "px-0 py-2.5 justify-center"}
                ${
                  active
                    ? "bg-muted text-foreground hover:bg-muted"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }
                ${className || ""}
              `}
            >
              <div className="relative flex-shrink-0">
                <Icon className="h-[18px] w-[18px]" />
                {badge && !expanded && (
                  <div className="absolute -top-1 -right-1">{badge}</div>
                )}
              </div>
              {expanded && (
                <span className="text-sm font-medium truncate">{label}</span>
              )}
              {badge && expanded && <div className="ml-auto">{badge}</div>}
            </Button>
          </TooltipTrigger>
          {!expanded && (
            <TooltipContent side="right" sideOffset={8}>
              {label}
            </TooltipContent>
          )}
        </Tooltip>
      </TooltipProvider>
    );
  },
);

export function SpaceContainer({
  space: initialSpace,
  initialEntries,
  currentDeviceId,
  currentDisplayName,
}: SpaceContainerProps) {
  const router = useRouter();
  const [space, setSpace] = useState(initialSpace);
  const effectiveExpiry = roomExpiryTimestamp(space);
  const clientNow = useClientNow(30_000, effectiveExpiry);
  const roomDetailsId = useId();
  const roomName = roomDisplayName(space);
  const pageTitle = roomPageTitle(space);
  useEffect(() => {
    document.title = pageTitle;
  }, [pageTitle]);
  const currentSpaceRef = useRef(space);
  currentSpaceRef.current = space;
  useEffect(() => { setSpace(initialSpace); }, [initialSpace]);
  const handleRoomUpdate = useCallback((next: Space) => {
    const previous = currentSpaceRef.current;
    if (next.id !== previous.id) return;
    const updated = { ...next, can_customize_identity: next.can_customize_identity ?? previous.can_customize_identity };
    migrateRoomBrowserState(previous, updated);
    currentSpaceRef.current = updated;
    setSpace(updated);
    if (previous.slug !== next.slug) router.replace(`/${next.slug}`);
  }, [router]);
  const [accessLost, setAccessLost] = useState(false);
  const reduceMotion = useReducedMotion();
  const { playMessageChime } = useSpaceSound();

  const {
    entries,
    timeline,
    startTransfer,
    handleNewEntry,
    handleReplaceEntry,
    handleUpdateEntry,
    handleRemoveEntry,
    connectionStatus,
    onlineCount,
    newItemsCount,
    historyRef,
    readingHistory,
    receiving,
    firstUnseenEntryId,
    unseenMessageCount,
    scrollToBottom,
  } = useSpaceRealtime({
    space,
    initialEntries,
    currentDeviceId,
    onIncomingMessage: playMessageChime,
    onRoomUpdated: handleRoomUpdate,
    onAccessLost: () => setAccessLost(true),
  });

  // Retain only the active divider until its exit transition finishes.
  const [dividerId, setDividerId] = useState<string | null>(null);
  useEffect(() => {
    if (firstUnseenEntryId) setDividerId(firstUnseenEntryId);
  }, [firstUnseenEntryId]);
  const hasPosted = timeline.length > 0;
  const [keepInitialComposerDuringUpload, setKeepInitialComposerDuringUpload] =
    useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [recoveryDialogOpen, setRecoveryDialogOpen] = useState(false);
  const [ownerRecoveryKey, setOwnerRecoveryKey] = useState("");
  const [inviteToken, setInviteToken] = useState(space.invite_token || "");
  const [accessBusy, setAccessBusy] = useState(false);

  // Sidebar state
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [sendModifier, setSendModifier] = useState("Ctrl");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setSendModifier("⌘");
  }, []);

  const isCreator = Boolean(
    currentDeviceId && space.creator_device_id === currentDeviceId,
  );
  const isPro = space.is_pro || false;
  const customRoomUrl = !isLegacyRoomSlug(space.slug);
  const roomExpired = Boolean(
    effectiveExpiry && clientNow !== null && Date.parse(effectiveExpiry) <= clientNow,
  );
  const canPost = !roomExpired && (isCreator || (space.can_write ?? space.delivery_mode !== "read_only"));
  const pendingInvite = useRef<{ key: string; request: ReturnType<typeof createRoomInvitation> } | null>(null);
  const prepareInvitation = useCallback(() => {
    const key = `${space.id}:${space.access_version}:${space.expires_at}`;
    if (pendingInvite.current?.key === key) return pendingInvite.current.request;
    const request = createRoomInvitation(space.id).finally(() => {
      if (pendingInvite.current?.request === request) pendingInvite.current = null;
    });
    pendingInvite.current = { key, request };
    return request;
  }, [space.id, space.access_version, space.expires_at]);
  const shareUrl = typeof window === "undefined" ? "" : window.location.origin + roomSharePath(space.slug, inviteToken);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const paramToken = params.get("it");
    const validParamToken =
      paramToken && /^[a-f0-9]{64}$/.test(paramToken) ? paramToken : "";
    const existingToken =
      (space.invite_token && /^[a-f0-9]{64}$/.test(space.invite_token)
        ? space.invite_token
        : "") ||
      validParamToken ||
      readSpaceInvitation(space);

    if (params.has("it")) {
      params.delete("it");
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + (params.size ? `?${params}` : ""),
      );
    }

    if (existingToken && /^[a-f0-9]{64}$/.test(existingToken)) {
      setInviteToken(existingToken);
      rememberSpaceInvitation(space, existingToken);
      return;
    }

    setInviteToken("");
    if (isCreator) {
      void prepareInvitation()
        .then((invitation) => {
          if (cancelled) return;
          setInviteToken(invitation.token);
          rememberSpaceInvitation(space, invitation.token, invitation.access_version);
        })
        .catch(() => {
          if (!cancelled) {
            toast.error("Unable to prepare an invitation. Try Share again after reconnecting.");
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isCreator, space, prepareInvitation]);

  const rotateInvitation = async () => {
    setAccessBusy(true);
    try {
      const invitation = await createRoomInvitation(space.id, true);
      setInviteToken(invitation.token);
      const updated = { ...space, code_enabled: false, pairing_expires_at: null, invite_token: invitation.token, access_version: invitation.access_version };
      rememberSpaceInvitation(updated, invitation.token, invitation.access_version);
      handleRoomUpdate(updated);
      toast.success("Recipient access revoked. Share the new link.");
    }
    finally { setAccessBusy(false); }
  };
  const updateRoomAccess = async (codeEnabled: boolean, expiresAt?: string | null) => {
    const updated = await setRoomAccess(space.id, { codeEnabled, ...(expiresAt !== undefined ? { expiresAt } : {}) });
    handleRoomUpdate(updated);
    if (expiresAt !== undefined) {
      try {
        const invitation = await createRoomInvitation(space.id);
        setInviteToken(invitation.token);
        rememberSpaceInvitation(updated, invitation.token, invitation.access_version);
        handleRoomUpdate({ ...updated, invite_token: invitation.token, invitation_id: invitation.id });
      } catch {
        setInviteToken("");
        removeBrowserValue(`woff_invite_${updated.slug}`);
        handleRoomUpdate({ ...updated, invite_token: "" });
        throw new Error("Time limit saved. Reopen Share to create an invitation link.");
      }
    }
    toast.success(expiresAt === undefined ? (codeEnabled ? "Room code opened" : "Room code closed") : expiresAt ? "Time limit updated" : "Time limit removed");
  };

  const changeRoomCode = async (code?: string) => {
    const updated = await rotateRoomCode(space.id, code);
    if (isCreator && ownerRecoveryKey) rememberSpaceOwnership({ ...updated, recovery_key: ownerRecoveryKey, invite_token: inviteToken });
    handleRoomUpdate(updated);
    toast.success("Room code changed");
  };

  const changeRoomIdentity = async (name: string, slug: string) => {
    const result = await updateRoomIdentity(space.id, name, slug);
    if (!result.ok) throw new Error(result.error);
    handleRoomUpdate(result.space);
    toast.success("Room saved");
  };

  const changeRoomDeliveryMode = async (mode: RoomDeliveryMode) => {
    const updated = await updateHandoffRoom(space.id, mode);
    handleRoomUpdate(updated);
    toast.success(mode === "read_only" ? "Room is now read-only" : "Room is now collaborative");
  };

  useEffect(() => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const rk = searchParams.get("rk");
      if (rk) {
        setOwnerRecoveryKey(rk);
        rememberSpaceOwnership({ ...space, recovery_key: rk });
        searchParams.delete("rk");
        searchParams.delete("created");
        const clean = searchParams.toString();
        const newUrl = window.location.pathname + (clean ? `?${clean}` : "");
        window.history.replaceState(window.history.state, "", newUrl);
      } else {
        setOwnerRecoveryKey(readSpaceRecoveryKey(space));
      }
    } catch {
      setOwnerRecoveryKey(readSpaceRecoveryKey(space));
    }

    if (isCreator) return;
    const savedKey = readSpaceRecoveryKey(space);
    if (!savedKey) return;
    void recoverSpace(space.slug, savedKey)
      .then((recovered) => {
        if (recovered) {
          rememberSpaceOwnership({ ...recovered.space, recovery_key: recovered.recovery_key });
          removeBrowserValue(`woff_invite_${space.slug}`);
          setInviteToken("");
          if (window.location.pathname === `/${space.slug}`) router.refresh();
          else router.replace(`/${space.slug}`);
        } else {
          for (const prefix of [
            "woff_recovery_",
            "woff_recovery_room_",
            "woff_recovery_owner_",
          ]) {
            removeBrowserValue(`${prefix}${space.slug}`);
          }
        }
      })
      .catch(() => {
        // Keep saved key for retry if network unavailable
      });
  }, [isCreator, router, space]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileSidebarOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen]);

  const codeOpen = space.code_enabled !== false
    && (!space.pairing_expires_at || clientNow === null || Date.parse(space.pairing_expires_at) > clientNow)
    && (!effectiveExpiry || clientNow === null || Date.parse(effectiveExpiry) > clientNow);
  const expiryLabel = useMemo(() => {
    if (!effectiveExpiry) return space.expiry_mode === "inactivity" ? "Inactivity limit" : "";
    if (clientNow === null) return "Time limit";
    const minutes = Math.ceil((Date.parse(effectiveExpiry) - clientNow) / 60_000);
    if (minutes <= 0) return "Expired";
    if (minutes < 60) return `${minutes}m left`;
    if (minutes < 1440) return `${Math.ceil(minutes / 60)}h left`;
    return `${Math.ceil(minutes / 1440)}d left`;
  }, [clientNow, effectiveExpiry, space.expiry_mode]);
  const showCenteredComposer = canPost && (!hasPosted || (keepInitialComposerDuringUpload &&
    timeline.every(item => item.id.startsWith("placeholder-"))));

  const handleComposerUploadStateChange = useCallback(
    (active: boolean) => {
      setKeepInitialComposerDuringUpload((current) =>
        active ? current || !hasPosted : false,
      );
    },
    [hasPosted],
  );

  const scheduleCopiedReset = () => {
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(space.slug);
      scheduleCopiedReset();
    } catch {
      const textArea = document.createElement("textarea");
      textArea.value = space.slug;
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      try {
        textArea.select();
        if (document.execCommand("copy")) {
          scheduleCopiedReset();
        } else {
          toast.error("Unable to copy room code");
        }
      } catch {
        toast.error("Unable to copy room code");
      } finally {
        document.body.removeChild(textArea);
      }
    }
  };

  const handleRecoveryAction = async () => {
    if (isCreator && ownerRecoveryKey) {
      try {
        await navigator.clipboard.writeText(ownerRecoveryKey);
        toast.success("Recovery key copied");
      } catch { toast.error("Unable to copy recovery key"); }
      return;
    }
    setMobileSidebarOpen(false);
    setRecoveryDialogOpen(true);
  };

  const openMobileSettings = () => {
    setMobileSidebarOpen(false);
    setMobileSettingsOpen(true);
  };

  const handleShare = useCallback(async () => {
    warmSharingControls();
    try {
      let token = inviteToken;
      if (space.secure_invites && !token) {
        if (!isCreator) { toast.info("Ask the owner for an invitation link to share."); return; }
        const invitation = await prepareInvitation();
        if (currentSpaceRef.current.access_version != null && invitation.access_version !== currentSpaceRef.current.access_version) return;
        token = invitation.token;
        setInviteToken(token);
        rememberSpaceInvitation(space, token, invitation.access_version);
      }
      setShareModalOpen(true);
      setMobileSidebarOpen(false);
      void recordRoomEvent(space.id, "share_initiated");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to prepare invitation"); }
  }, [inviteToken, isCreator, space, prepareInvitation]);

  const renderSettingsContent = (closeSettings: () => void) => (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold">Settings</h4>
        <AnimatedThemeToggler className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </div>
      <Button variant="outline" size="sm" className="w-full justify-start gap-2" onClick={() => { closeSettings(); void handleShare(); }}><Share className="h-4 w-4" />Sharing & time limit</Button>
      {isCreator ? (
        <>
          <Link href="/dashboard" className="block rounded-lg px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Sender dashboard</Link>
          <details className="border-t pt-3">
            <summary className="cursor-pointer rounded text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Recovery key</summary>
            <div className="mt-3 space-y-2.5">
              {ownerRecoveryKey && (
                <Button
                  variant="outline"
                  className="h-auto flex w-full items-center justify-between gap-2 rounded-lg bg-muted/40 p-2.5 font-mono text-[11px] font-normal"
                  onClick={() => void handleRecoveryAction()}
                  aria-label="Copy recovery key"
                >
                  <span className="min-w-0 break-all text-left">{ownerRecoveryKey}</span>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={accessBusy} onClick={async () => { setAccessBusy(true); try { const recovery_key = await rotateRoomRecoveryKey(space.id); rememberSpaceOwnership({ ...space, recovery_key }); setOwnerRecoveryKey(recovery_key); toast.success("Recovery key replaced. Save the new key."); } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to replace key"); } finally { setAccessBusy(false); } }} className="h-8 w-full text-xs">{accessBusy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Replace key</Button>
            </div>
          </details>
          <div className="border-t pt-2"><Button variant="ghost" size="sm" className="w-full justify-start gap-2 px-2 text-red-500 hover:bg-red-500/10 hover:text-red-600" onClick={() => { closeSettings(); setDeleteDialogOpen(true); }}><Trash2 className="h-4 w-4" />Delete room</Button></div>
        </>
      ) : <Button variant="ghost" size="sm" className="w-full justify-start gap-2 px-2" onClick={() => { closeSettings(); setRecoveryDialogOpen(true); }}><KeyRound className="h-4 w-4" />Recover ownership</Button>}
    </div>
  );

  const renderSidebarContent = (isMobile: boolean = false) => {
    const isCurrentlyExpanded = isMobile || sidebarExpanded;

    return (
      <div className={styles.sidebar}>
        {/* Top: Logo + Toggle */}
        <div
          className={`flex items-center ${
            isCurrentlyExpanded ? "justify-between px-5" : "justify-center"
          } h-16 flex-shrink-0`}
        >
          {isCurrentlyExpanded ? (
            <div className="flex items-center gap-2">
              <Link href={`/?room=${space.slug}`} title="Back to home" className="inline-flex rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                <Logo
                  width={90}
                  height={28}
                  className="cursor-pointer hover:opacity-80 transition-opacity"
                />
              </Link>
              {isPro && (
                <Badge variant="outline" className="rounded-md border-orange-500/30 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-orange-800 dark:text-orange-300">
                  PRO
                </Badge>
              )}
            </div>
          ) : null}
          {!isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarExpanded((prev) => !prev)}
              aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
              aria-expanded={sidebarExpanded}
              className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              {sidebarExpanded ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>

        <div className={isCurrentlyExpanded ? "px-4 pb-5 pt-1" : "space-y-1 px-2 py-3"}>
          {isCurrentlyExpanded ? (
            <div className={styles.pass}>
              <button
                type="button"
                onClick={handleCopy}
                className={styles.copy}
                aria-label={customRoomUrl ? "Copy room address" : "Copy room code"}
                title={customRoomUrl ? "Copy room address" : "Copy room code"}
              >
                <span className="flex w-full items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                  {customRoomUrl ? "Room address" : "Room code"}
                  <span className={codeOpen ? styles.open : styles.closed}>{codeOpen ? "Open" : "Closed"}</span>
                </span>
                <span className="flex w-full items-center justify-between gap-3">
                  <span dir="ltr" className={customRoomUrl ? styles.address : styles.code}>{space.slug}</span>
                  <span className={styles.copyIcon} aria-live="polite">
                    {copied ? <><Check size={15} className="text-emerald-600 dark:text-emerald-400" /><span className="sr-only">Copied</span></> : <Copy size={15} />}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onPointerEnter={warmSharingControls}
                onFocus={warmSharingControls}
                onClick={() => void handleShare()}
                className={styles.invite}
              >
                <QrCode size={17} aria-hidden />
                Share room
                <Share size={15} className="ml-auto text-muted-foreground" aria-hidden />
              </button>
            </div>
          ) : (
            <>
              <SidebarButton
                expanded={false}
                icon={copied ? Check : Copy}
                label={`Copy room ${customRoomUrl ? "address" : "code"} ${space.slug}`}
                onClick={handleCopy}
              />
              <SidebarButton
                expanded={false}
                icon={Share}
                label="Share room"
                onClick={() => void handleShare()}
              />
            </>
          )}
        </div>

        {/* Embedded searchable files browser */}
        {isCurrentlyExpanded ? (
          <div className="flex min-h-52 flex-1 flex-col overflow-hidden">
            <ActivitySidebar entries={entries} isOpen={true} spaceSlug={space.slug} />
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <div className={`mt-auto border-t border-border/70 py-2.5 ${isCurrentlyExpanded ? "px-3" : "px-2"}`}>
          {isCreator && (
            <SidebarButton
              expanded={isCurrentlyExpanded}
              icon={KeyRound}
              label={ownerRecoveryKey ? "Copy recovery key" : "Recover ownership"}
              onClick={() => void handleRecoveryAction()}
              className="min-h-11 md:min-h-10"
            />
          )}
          <div className="flex items-center gap-1">
            {isMobile ? (
              <SidebarButton expanded icon={Settings} label="Settings" onClick={openMobileSettings} className="min-h-11 flex-1" />
            ) : (
              <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
                <PopoverTrigger asChild>
                  <SidebarButton
                    expanded={isCurrentlyExpanded}
                    icon={Settings}
                    label="Settings"
                    active={settingsOpen}
                    className="min-h-10 flex-1"
                  />
                </PopoverTrigger>
                <PopoverContent
                  className="w-64 max-h-[calc(100dvh-2rem)] overflow-y-auto p-0"
                  side="right"
                  align="end"
                  sideOffset={8}
                >
                  {renderSettingsContent(() => setSettingsOpen(false))}
                </PopoverContent>
              </Popover>
            )}
            {isCurrentlyExpanded && (
              <AnimatedThemeToggler className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:size-10" />
            )}
          </div>
        </div>
      </div>
    );
  };

  if (roomExpired) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-4 text-center">
          <h1 className="text-2xl font-semibold">This room has expired</h1>
          <p className="text-sm text-muted-foreground">Its files and notes are no longer available.</p>
          <Button asChild><Link href="/">Start sharing</Link></Button>
        </div>
      </main>
    );
  }

  if (accessLost) return <main className="p-8 text-center">This room is no longer available. <Link href="/" className="underline">Go home</Link></main>;

  return (
    <div className={styles.room} data-collapsed={!sidebarExpanded} data-empty={!hasPosted}>
      {/* Desktop sidebar */}
      <aside className={styles.rail} aria-label="Room sidebar">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile hamburger button */}
      <Button
        variant="outline"
        size="icon"
        onClick={() => setMobileSidebarOpen(true)}
        aria-label="Open sidebar"
        className="md:hidden fixed top-2.5 left-2 z-40 h-11 w-11 rounded-lg bg-card border-border text-foreground hover:bg-muted"
      >
        <Menu className="size-[18px]" />
      </Button>

      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div
          className="md:hidden fixed inset-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation sidebar"
        >
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-[min(300px,calc(100vw-44px))] bg-card border-r border-border animate-in slide-in-from-left duration-200 flex flex-col">
            <div className="absolute top-2.5 right-3 z-10">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close sidebar"
                className="h-11 w-11 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <main className={styles.workspace}>
        <header className={styles.header}>
          <div className="flex h-full w-full items-center gap-2 pl-[60px] pr-3 sm:gap-5 sm:pr-6 md:px-6 lg:px-8">
            <Popover>
              <h1 className="min-w-0 flex-1">
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Room details: ${roomName}`}
                    className="group -ml-2 inline-flex h-11 max-w-full items-center gap-1.5 rounded-lg px-2 text-left text-[15px] font-semibold tracking-tight transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted/60 sm:text-[17px]"
                  >
                    <span dir="auto" className="min-w-0 truncate">{roomName}</span>
                    <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                  </button>
                </PopoverTrigger>
              </h1>
              <PopoverContent
                align="start"
                sideOffset={8}
                collisionPadding={12}
                aria-labelledby={roomDetailsId}
                className="w-80 max-w-[calc(100vw-1.5rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-xl border-border p-4 shadow-lg"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 id={roomDetailsId} className="text-xs font-medium text-muted-foreground">Room details</h2>
                  {isPro && <Badge variant="outline" className="rounded-md border-orange-500/30 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-orange-800 dark:text-orange-300">PRO</Badge>}
                </div>
                <p dir="auto" className="mt-2 text-base font-semibold leading-relaxed [overflow-wrap:anywhere]">{roomName}</p>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs">
                  <span className="text-muted-foreground">{customRoomUrl ? "Room address" : "Room code"}</span>
                  <span className={`inline-flex items-center gap-1.5 ${codeOpen ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}`}>
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${codeOpen ? "bg-emerald-500" : "bg-zinc-400"}`} />
                    {codeOpen ? "Code open" : "Code closed"}
                  </span>
                </div>
                <Button
                  variant="outline"
                  type="button"
                  onClick={handleCopy}
                  aria-label={`Copy room ${customRoomUrl ? "address" : "code"} ${space.slug}`}
                  className="mt-2 h-auto min-h-11 w-full justify-between gap-3 rounded-lg bg-muted/25 px-3 py-2 text-left"
                >
                  <span dir="ltr" className={`min-w-0 whitespace-normal font-mono text-sm [overflow-wrap:anywhere] ${customRoomUrl ? "" : "tracking-widest"}`}>{space.slug}</span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-normal text-muted-foreground" aria-live="polite">
                    {copied ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-500" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </span>
                </Button>
                <dl className="mt-4 space-y-2 border-t border-border/60 pt-3 text-xs">
                  {expiryLabel && <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-muted-foreground">Time limit</dt>
                    <dd className="text-right leading-relaxed">{space.expires_at && clientNow !== null ? new Date(space.expires_at).toLocaleString() : expiryLabel}</dd>
                  </div>}
                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-muted-foreground">You are</dt>
                    <dd dir="auto" className="text-right [overflow-wrap:anywhere]">{currentDisplayName}</dd>
                  </div>
                </dl>
              </PopoverContent>
            </Popover>
            <div className="flex shrink-0 items-center gap-3 sm:gap-5">
              {expiryLabel && <span className="hidden items-center gap-1.5 whitespace-nowrap text-[13px] text-muted-foreground sm:inline-flex"><Clock3 aria-hidden="true" className="h-3.5 w-3.5" />{expiryLabel}</span>}
              <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs text-muted-foreground sm:text-[13px]" role="status">
                <span aria-hidden className={`size-[7px] rounded-full ${connectionStatus === "connected" ? "bg-emerald-500" : "bg-amber-500"}`} />
                {connectionStatus === "connected" ? `${onlineCount} online` : connectionStatus === "connecting" ? "Connecting" : "Offline"}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-11 w-11 gap-0 rounded-xl border-transparent bg-foreground p-0 text-background shadow-none hover:bg-foreground/85 hover:text-background sm:w-auto sm:gap-2 sm:px-4 md:h-10"
                onPointerEnter={warmSharingControls}
                onFocus={warmSharingControls}
                onClick={handleShare}
                aria-label="Share room"
              >
                <Share className="h-4 w-4" />
                <span className="hidden sm:inline">Share</span>
              </Button>
            </div>
          </div>
        </header>

        <div ref={historyRef} className={styles.history} role="region" aria-label="Room messages" tabIndex={0}>
          <div className="mx-auto flex min-h-full w-full max-w-screen-xl flex-none flex-col px-3 min-[360px]:px-4 sm:px-6 lg:px-10">
            {(space.welcome_text || (!canPost && hasPosted)) && (
              <section aria-label="Room information" className="mx-auto mt-6 w-full max-w-2xl space-y-2 rounded-xl border border-border bg-card px-4 py-3">
                {space.welcome_text && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{space.welcome_text}</p>}
                {!canPost && hasPosted && <p className="text-sm">Read-only room</p>}
              </section>
            )}
            {!canPost && !hasPosted && (
              <section className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div aria-hidden className="relative mb-6 aspect-[1.18] w-16"><PaperPlane /></div>
                <h2 className="text-xl font-semibold tracking-tight">Read-only room</h2>
                <p className="mt-2 max-w-[270px] text-sm leading-relaxed text-muted-foreground">
                  You can read messages and download files here as they arrive.
                </p>
              </section>
            )}
            <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-6 py-8 empty:hidden">
              <AnimatePresence initial={false} mode="popLayout">
                {!showCenteredComposer && timeline.map((entry) => (
                  <motion.div
                    key={transferKey(entry) ?? entry.renderKey ?? entry.id}
                    layout={reduceMotion ? false : "position"}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reduceMotion ? 0 : -6, scale: reduceMotion ? 1 : 0.98, pointerEvents: "none" }}
                    transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {entry.id === (firstUnseenEntryId || dividerId) && (
                      <UnreadDivider count={firstUnseenEntryId ? unseenMessageCount : 0} onExit={() => setDividerId(null)} />
                    )}
                    <EntryCard
                      canWrite={canPost}
                      entry={entry}
                      startTransfer={startTransfer}
                      spaceSlug={space.slug}
                      currentDeviceId={currentDeviceId || null}
                      onDelete={handleRemoveEntry}
                      onUpdate={handleUpdateEntry}
                      onReplace={handleReplaceEntry}
                      onNewEntry={handleNewEntry}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div className={showCenteredComposer ? styles.center : canPost ? styles.dock : styles.readOnlyDock}>
              {readingHistory && (
                <button
                  type="button"
                  className={styles.jump}
                  onClick={scrollToBottom}
                  aria-label={newItemsCount
                    ? `Jump to latest, ${newItemsCount} new ${newItemsCount === 1 ? "message" : "messages"}`
                    : receiving ? "Jump to incoming upload" : "Jump to latest"}
                >
                  <ArrowDown size={20} aria-hidden />
                  {newItemsCount > 0 ? (
                    <span className={styles.count} aria-hidden>{newItemsCount > 99 ? "99+" : newItemsCount}</span>
                  ) : receiving && <span className={styles.receiving} aria-hidden />}
                </button>
              )}
              {canPost && (
                <div className={showCenteredComposer ? "w-full max-w-[800px]" : "mx-auto max-w-2xl"}>
                  <Composer
                    spaceId={space.id}
                    spaceSlug={space.slug}
                    onNewEntry={handleNewEntry}
                    onUpdateEntry={handleUpdateEntry}
                    onReplaceEntry={handleReplaceEntry}
                    onRemoveEntry={handleRemoveEntry}
                    onUploadStateChange={handleComposerUploadStateChange}
                    startTransfer={startTransfer}
                    currentDeviceId={currentDeviceId}
                    centered={showCenteredComposer}
                  />
                  {showCenteredComposer && (
                    <div className={styles.hints}>
                      <span className="inline-flex items-center gap-2">
                        <ClipboardPaste size={14} aria-hidden />
                        <span className={styles.desktopHint}>Drop files anywhere or paste from your clipboard</span>
                        <span className={styles.touchHint}>Paste text, links or files</span>
                      </span>
                      <span className={styles.shortcut}>
                        <kbd>{sendModifier}</kbd><kbd>Enter</kbd> to send
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Reusable Modals & Dialogs */}
      <SpaceModals
        space={space}
        shareModalOpen={shareModalOpen}
        setShareModalOpen={setShareModalOpen}
        sharingControls={
          shareModalOpen && <RoomSharingControls
            space={space}
            shareUrl={shareUrl}
            isCreator={isCreator}
            codeOpen={codeOpen}
            onAccessChange={updateRoomAccess}
            onRotateCode={changeRoomCode}
            onRevokeAccess={rotateInvitation}
            onIdentityChange={changeRoomIdentity}
            onDeliveryModeChange={changeRoomDeliveryMode}
          />
        }
        settingsContent={renderSettingsContent(() => setMobileSettingsOpen(false))}
        deleteDialogOpen={deleteDialogOpen}
        setDeleteDialogOpen={setDeleteDialogOpen}
        recoveryDialogOpen={recoveryDialogOpen}
        setRecoveryDialogOpen={setRecoveryDialogOpen}
        mobileSettingsOpen={mobileSettingsOpen}
        setMobileSettingsOpen={setMobileSettingsOpen}
      />
    </div>
  );
}
