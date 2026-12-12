"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, Check, ChevronDown, Clock, Copy, Hash, Infinity, Link2, Loader2, RefreshCw, ShieldCheck, UserRoundMinus, UsersRound } from "lucide-react";
import { toast } from "sonner";
import type { RoomDeliveryMode, Space } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CustomDateTimePicker } from "./custom-date-time-picker";
import { RoomQr } from "./room-qr";
import { RoomIdentityEditor } from "./room-identity-editor";
import { isLegacyRoomSlug } from "@/lib/room-slug";
import { roomExpiryTimestamp } from "@/lib/utils";

type TimeChoice = "none" | "hour" | "day" | "week" | "custom";

export function RoomSharingControls({
  space,
  shareUrl,
  isCreator,
  codeOpen,
  onAccessChange,
  onRotateCode,
  onRevokeAccess,
  onIdentityChange,
  onDeliveryModeChange,
}: {
  space: Space;
  shareUrl: string;
  isCreator: boolean;
  codeOpen: boolean;
  onAccessChange: (codeEnabled: boolean, expiresAt?: string | null) => Promise<void>;
  onRotateCode: (code?: string) => Promise<void>;
  onRevokeAccess: () => Promise<void>;
  onIdentityChange: (name: string, slug: string) => Promise<void>;
  onDeliveryModeChange: (mode: RoomDeliveryMode) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingCode, setEditingCode] = useState(false);
  const [newCode, setNewCode] = useState(isLegacyRoomSlug(space.slug) ? space.slug : "");
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [timeChoice, setTimeChoice] = useState<TimeChoice>(space.expires_at ? "custom" : "none");
  const [customDateOpen, setCustomDateOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const pending = useRef(false);
  const customDateTriggerRef = useRef<HTMLButtonElement>(null);
  const customUrl = !isLegacyRoomSlug(space.slug);
  const canCustomize = isCreator && space.can_customize_identity === true;
  const deliveryMode = space.delivery_mode ?? "collaborative";
  const deadline = roomExpiryTimestamp(space);
  const noLimitActive = !space.expires_at && space.expiry_mode !== "inactivity";

  useEffect(() => {
    setNewCode(isLegacyRoomSlug(space.slug) ? space.slug : "");
    setTimeChoice(space.expires_at ? "custom" : "none");
  }, [space.slug, space.expires_at]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  async function run(name: string, action: () => Promise<void>) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(name);
    setError("");
    try {
      await action();
      if (name === "code") setEditingCode(false);
      if (name === "revoke") setConfirmRevoke(false);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Try again.";
      if (name === "delivery") toast.error(message);
      else setError(message);
      return false;
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  async function saveDeadline(choice: TimeChoice = timeChoice) {
    let expiresAt: string | null = null;
    if (choice === "hour") {
      expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    } else if (choice === "day") {
      expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    } else if (choice === "week") {
      expiresAt = new Date(Date.now() + 604_800_000).toISOString();
    } else if (choice === "none") {
      expiresAt = null;
    }
    await run("time", () => onAccessChange(codeOpen, expiresAt));
  }

  return (
    <div className="min-w-0">
      <section>
        <div className="flex items-center justify-between gap-3 py-5 sm:gap-6 sm:py-6">
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-muted-foreground">
              {customUrl ? "Room address" : "Room code"}
            </h3>
            <div className="my-1.5 flex min-w-0 items-center gap-x-1 sm:gap-x-3">
              <span className={`${customUrl ? "min-w-0 font-mono text-base font-semibold [overflow-wrap:anywhere] sm:text-lg" : "font-mono text-[28px] font-medium leading-none tracking-[.08em] min-[380px]:text-4xl sm:text-[42px] sm:tracking-[.13em]"} ${codeOpen ? "" : "text-muted-foreground"}`}>
                {space.slug}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
                disabled={!codeOpen}
                aria-label={customUrl ? "Copy room address" : "Copy room code"}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(space.slug);
                    setCopied(true);
                    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
                    copiedTimerRef.current = setTimeout(() => {
                      setCopied(false);
                      copiedTimerRef.current = null;
                    }, 2000);
                  } catch { toast.error("Unable to copy room code"); }
                }}
              >
                {copied ? <Check size={18} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={17} />}
              </Button>
            </div>
            {isCreator && (
              <button
                type="button"
                onClick={() => { setEditingCode(!editingCode); setEditingIdentity(false); setError(""); }}
                disabled={Boolean(busy)}
                aria-expanded={editingCode}
                aria-controls="room-code-editor"
                className="flex min-h-9 items-center gap-1.5 rounded text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <RefreshCw size={14} aria-hidden />
                {editingCode ? "Cancel" : canCustomize && !customUrl ? "Change code" : "New code"}
              </button>
            )}
          </div>
          <RoomQr key={shareUrl} url={shareUrl} />
        </div>
        {editingCode && canCustomize && (
          <form id="room-code-editor" onSubmit={(event) => { event.preventDefault(); void run("code", () => onRotateCode(newCode)); }} className="mb-5 space-y-2.5">
            <label htmlFor="new-room-code" className="text-xs font-medium">New code</label>
            <div className="flex gap-2">
              <Input id="new-room-code" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} value={newCode} onChange={(event) => setNewCode(event.target.value.replace(/\D/g, "").slice(0, 4))} className="h-9 min-w-0 rounded-lg font-mono tracking-widest" aria-describedby="new-room-code-help" />
              <Button type="submit" size="sm" disabled={Boolean(busy) || newCode.length !== 4 || newCode === space.slug} className="h-9">Save</Button>
              <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" disabled={Boolean(busy)} aria-label="Generate new room code" onClick={() => void run("code", () => onRotateCode())}>{busy === "code" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</Button>
            </div>
            <p id="new-room-code-help" className="text-[11px] text-muted-foreground">4 digits. The old code stops working. Members stay connected.</p>
          </form>
        )}
        {editingCode && !canCustomize && (
          <div id="room-code-editor" className="mb-5 space-y-2.5">
            <p className="text-xs text-muted-foreground">Generate a random code to replace this room address. Existing members and invitation links keep working.</p>
            <Button type="button" size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void run("code", () => onRotateCode())}>
              {busy === "code" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Generate new room code
            </Button>
          </div>
        )}
      </section>


      <section className="flex items-center justify-between gap-3 border-t py-4">
        <div className="flex items-start gap-2.5">
          {customUrl ? <Link2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <Hash className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
          <div>
            <h3 className="text-sm font-medium">{customUrl ? "Join by address" : "Join by code"}</h3>
            <p id="room-join-status" className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {codeOpen ? `Anyone with this ${customUrl ? "address" : "code"} can join.` : "Turned off. Invitation links still work."}
            </p>
          </div>
        </div>
        {isCreator ? (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void run("access", () => onAccessChange(!codeOpen))}
            role="switch"
            aria-checked={codeOpen}
            aria-label={customUrl ? "Allow joining with room address" : "Allow joining with room code"}
            aria-describedby="room-join-status"
            className="flex h-11 w-11 shrink-0 items-center justify-end rounded-xl disabled:opacity-60"
          >
            <span className={`flex h-6 w-10 items-center rounded-full p-[3px] transition-colors ${codeOpen ? "bg-emerald-600" : "bg-zinc-400 dark:bg-zinc-600"}`}>
              <span className={`grid size-[18px] place-items-center rounded-full bg-white shadow-sm transition-transform ${codeOpen ? "translate-x-4" : ""}`}>
                {busy === "access" && <Loader2 className="size-3 animate-spin text-zinc-700" />}
              </span>
            </span>
          </button>
        ) : <span className="text-xs text-muted-foreground">{codeOpen ? "Open" : "Closed"}</span>}
      </section>

      {canCustomize && (
        <section className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t py-4">
          <div className="flex min-w-0 items-start gap-2.5">
            <UsersRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <label htmlFor="room-delivery-mode" className="block text-sm font-medium">Recipient access</label>
              <p id="room-delivery-description" className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {deliveryMode === "read_only"
                  ? "Guests can view and download."
                  : "Guests with posting access can add files and notes."}
              </p>
            </div>
          </div>
          <div className="relative ml-auto shrink-0">
            <select
              id="room-delivery-mode"
              aria-describedby="room-delivery-description"
              aria-busy={busy === "delivery"}
              value={deliveryMode}
              disabled={Boolean(busy)}
              onChange={(event) => {
                const mode = event.target.value === "read_only" ? "read_only" : "collaborative";
                void run("delivery", () => onDeliveryModeChange(mode));
              }}
              className="h-10 cursor-pointer appearance-none rounded-lg border border-border bg-background py-1 pl-3 pr-8 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60"
            >
              <option value="read_only">Read-only</option>
              <option value="collaborative">Collaborative</option>
            </select>
            {busy === "delivery"
              ? <Loader2 className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
              : <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />}
          </div>
        </section>
      )}

      {canCustomize && <section className="border-t py-4">
        {editingIdentity ? <RoomIdentityEditor key={`${space.id}-${space.slug}-${space.name}`} space={space} onCancel={() => setEditingIdentity(false)} onSave={async (name, slug) => {
          if (pending.current) throw new Error("A room update is already in progress.");
          pending.current = true;
          setBusy("identity");
          try { await onIdentityChange(name, slug); setEditingIdentity(false); }
          finally { pending.current = false; setBusy(null); }
        }} /> : <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <Link2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Room name &amp; URL</h3>
              <p className="mt-1 truncate text-xs text-muted-foreground">{space.name || space.title || `Room ${space.slug}`}</p>
            </div>
          </div>
          <Button type="button" size="sm" variant="ghost" disabled={Boolean(busy)} className="h-9 shrink-0 rounded-lg bg-transparent px-3 text-xs" onClick={() => { setEditingCode(false); setEditingIdentity(true); }}>Edit</Button>
        </div>}
      </section>}

      {isCreator && (
        <section className="border-t py-4">
          <div className="flex items-start gap-2.5">
            <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className={canCustomize ? "space-y-1" : "flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1"}>
                <h3 className="text-sm font-medium">Time limit</h3>
                {deadline ? (
                  <time className="block text-[13px]" dateTime={deadline}>
                    {new Date(deadline).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </time>
                ) : <span className="text-[13px]">No automatic closing</span>}
              </div>
              {!canCustomize && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Free rooms close after 48 hours. Pro owners can change this.</p>}
            </div>
            {canCustomize && space.expires_at && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={Boolean(busy)}
                onClick={() => void run("time", () => onAccessChange(codeOpen, null))}
                className="h-9 shrink-0 px-2 text-xs text-muted-foreground"
              >
                Remove
              </Button>
            )}
          </div>
          {canCustomize && (
            <div className="mt-3 space-y-3">
              <div role="group" aria-label="Room time limit" className="grid grid-cols-[1.25fr_1fr_1fr_1fr_1.3fr] gap-0.5 rounded-xl bg-muted p-1 min-[380px]:grid-cols-5">
                {[
                  { id: "none" as const, label: "No limit" },
                  { id: "hour" as const, label: "1 hour", short: "1h" },
                  { id: "day" as const, label: "24 hours", short: "24h" },
                  { id: "week" as const, label: "7 days", short: "7d" },
                  { id: "custom" as const, label: "Custom", icon: Calendar },
                ].map((opt) => {
                  const active = timeChoice === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      ref={opt.id === "custom" ? customDateTriggerRef : undefined}
                      type="button"
                      disabled={Boolean(busy)}
                      aria-label={opt.label}
                      aria-pressed={active}
                      onClick={() => {
                        if (opt.id === "custom") setCustomDateOpen(true);
                        else setTimeChoice(opt.id);
                        setError("");
                      }}
                      className={`flex h-9 items-center justify-center gap-1 rounded-lg px-0.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 disabled:opacity-50 sm:text-xs ${
                        active
                          ? "bg-white text-foreground shadow-sm ring-1 ring-black/[0.04] dark:bg-[#29292d] dark:ring-white/[0.06]"
                          : "bg-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      {Icon && <Icon className={`hidden h-3 w-3 sm:block ${active ? "text-orange-500" : ""}`} />}
                      {opt.short ? (
                        <>
                          <span className="hidden min-[380px]:inline">{opt.label}</span>
                          <span className="min-[380px]:hidden">{opt.short}</span>
                        </>
                      ) : opt.label}
                    </button>
                  );
                })}
              </div>

              {timeChoice === "custom" ? (
                <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => { setError(""); setCustomDateOpen(true); }} className="h-10 w-full gap-2 rounded-xl border-border/70 bg-transparent text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />Edit date & time
                </Button>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 px-3.5 py-3 dark:bg-white/[0.025]">
                  <div className="flex items-start gap-2.5 text-xs">
                    {timeChoice === "none" ? <Infinity className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> : <Clock className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />}
                    <div>
                      <p className="font-medium">{timeChoice === "none" ? "No automatic closing" : `Close in ${timeChoice === "hour" ? "1 hour" : timeChoice === "day" ? "24 hours" : "7 days"}`}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{timeChoice === "none" ? "Open until you close or delete the room." : "The countdown starts when you apply."}</p>
                    </div>
                  </div>
                  {timeChoice === "none" && noLimitActive ? (
                    <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-muted-foreground"><Check className="h-3 w-3" />Active</span>
                  ) : <Button
                    type="button"
                    size="sm"
                    disabled={Boolean(busy)}
                    onClick={() => void saveDeadline()}
                    variant="primary" className="h-9 shrink-0 px-3 text-xs"
                  >
                    {busy === "time" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Apply"}
                  </Button>}
                </div>
              )}

              {!space.expires_at && timeChoice === "none" && space.expiry_mode === "inactivity" && (
                <p className="text-[11px] text-muted-foreground">
                  This room still has its previous inactivity limit. Apply to remove it.
                </p>
              )}

              <Dialog open={customDateOpen} onOpenChange={setCustomDateOpen}>
                <DialogContent
                  onCloseAutoFocus={(event) => { event.preventDefault(); customDateTriggerRef.current?.focus({ preventScroll: true }); }}
                  className="flex max-h-[calc(100dvh-2rem)] max-w-[440px] flex-col gap-0 overflow-hidden rounded-3xl border-zinc-200 bg-white p-0 dark:border-white/10 dark:bg-[#141416] [&>button:last-child]:right-4 [&>button:last-child]:top-4 [&>button:last-child]:flex [&>button:last-child]:h-8 [&>button:last-child]:w-8 [&>button:last-child]:items-center [&>button:last-child]:justify-center [&>button:last-child]:rounded-full [&>button:last-child]:bg-transparent [&>button:last-child]:hover:bg-muted">
                  <DialogHeader className="shrink-0 border-b border-border/50 p-5 pr-12 text-left">
                    <DialogTitle className="flex items-center gap-2 text-lg"><Calendar className="h-4 w-4 text-orange-500" />Custom time limit</DialogTitle>
                    <DialogDescription className="text-xs">Choose when this room closes, in your local time.</DialogDescription>
                  </DialogHeader>
                  <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
                    <CustomDateTimePicker
                      initialDate={space.expires_at}
                      onApply={async (iso) => {
                        const saved = await run("time", () => onAccessChange(codeOpen, iso));
                        if (saved) {
                          setTimeChoice("custom");
                          setCustomDateOpen(false);
                        }
                      }}
                      isBusy={Boolean(busy)}
                    />
                    {error && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          )}
        </section>
      )}

      {error && !customDateOpen && !confirmRevoke && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">{error}</p>}

      {isCreator && (
        <details
          className="group border-t pt-1"
          onToggle={(event) => {
            if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "nearest" });
          }}
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 text-sm font-medium outline-none [&::-webkit-details-marker]:hidden [&:hover>span]:bg-muted [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-ring">
            <ShieldCheck className="size-4 text-muted-foreground" />Advanced access
            <span className="ml-auto grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors">
              <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
            </span>
          </summary>
          <div className="flex flex-col items-start gap-3 pb-4 pl-[26px] duration-200 animate-in fade-in slide-in-from-top-1 sm:flex-row sm:items-center sm:gap-5">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Remove everyone else and disable the current link and {customUrl ? "room address" : "room code"}.
            </p>
            <Dialog open={confirmRevoke} onOpenChange={(next) => {
              if (busy) return;
              setError("");
              setConfirmRevoke(next);
            }}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(busy)}
                  className="shrink-0 gap-2 rounded-xl border-red-200 bg-transparent px-3 text-[13px] text-red-700 hover:bg-red-50 hover:text-red-800 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-400/10 dark:hover:text-red-200"
                >
                  <UserRoundMinus size={16} aria-hidden />
                  Revoke access
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[410px] gap-5 overflow-y-auto bg-card p-5 sm:p-6">
                <DialogHeader className="space-y-3 text-left">
                  <DialogTitle className="pr-6 leading-snug">Revoke access for everyone else?</DialogTitle>
                  <DialogDescription className="leading-relaxed">
                    Only you will keep access. The invitation link will be replaced and joining by {customUrl ? "address" : "code"} will turn off. Anyone who downloaded files will keep their copies.
                  </DialogDescription>
                </DialogHeader>
                {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => { setError(""); setConfirmRevoke(false); }}>Cancel</Button>
                  <Button type="button" variant="destructive" className="gap-2 bg-red-700 text-white hover:bg-red-800" disabled={Boolean(busy)} onClick={() => void run("revoke", onRevokeAccess)}>
                    {busy === "revoke" && <Loader2 className="size-4 animate-spin" />}
                    Revoke access
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </details>
      )}
    </div>
  );
}
