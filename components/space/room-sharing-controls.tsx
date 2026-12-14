"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, Check, ChevronDown, Clock, Hash, Link2, Loader2, RefreshCw, ShieldCheck, UserRoundMinus, UsersRound } from "lucide-react";
import { toast } from "sonner";
import type { RoomDeliveryMode, Space } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CustomDateTimePicker } from "./custom-date-time-picker";
import { RoomInvitation } from "./room-invitation";
import styles from "./room-sharing.module.css";
import { RoomIdentityEditor } from "./room-identity-editor";
import { isLegacyRoomSlug } from "@/lib/room-slug";
import { roomExpiryTimestamp } from "@/lib/utils";

type TimeChoice = "none" | "hour" | "day" | "week" | "custom";
type Editor = "code" | "identity" | "time";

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
  const [editor, setEditor] = useState<Editor | null>(null);
  const editingCode = isCreator && editor === "code";
  const editingTime = editor === "time";
  const panel = useRef<HTMLDivElement>(null);
  const [newCode, setNewCode] = useState(isLegacyRoomSlug(space.slug) ? space.slug : "");
  const [timeChoice, setTimeChoice] = useState<TimeChoice>(space.expires_at ? "custom" : "none");
  const [customDateOpen, setCustomDateOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const pending = useRef(false);
  const customDateTriggerRef = useRef<HTMLButtonElement | null>(null);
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
    if (editor || error) panel.current?.scrollIntoView({ block: "nearest" });
  }, [editor, error]);

  function toggleEditor(next: Editor) {
    setError("");
    setNewCode(customUrl ? "" : space.slug);
    setTimeChoice(space.expires_at ? "custom" : "none");
    setEditor(current => current === next ? null : next);
  }

  function openCustomDate(trigger: HTMLButtonElement) {
    customDateTriggerRef.current = trigger;
    setError("");
    setCustomDateOpen(true);
  }

  async function run(name: string, action: () => Promise<void>) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(name);
    setError("");
    try {
      await action();
      if (name === "code" || (name === "time" && !customDateOpen)) setEditor(null);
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
    <div className={styles.sharing}>
      <RoomInvitation
        space={space}
        shareUrl={shareUrl}
        codeOpen={codeOpen}
        isCreator={isCreator}
        editing={editingCode}
        busy={Boolean(busy)}
        onEdit={() => toggleEditor("code")}
      />
      {editingCode && <div ref={panel} id="room-code-editor" className={styles.panel}>
        {canCustomize ? (
          <form onSubmit={(event) => { event.preventDefault(); void run("code", () => onRotateCode(newCode)); }} className="space-y-2.5">
            <label htmlFor="new-room-code" className="text-xs font-medium">New code</label>
            <div className="flex gap-2">
              <Input
                id="new-room-code" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4}
                value={newCode} onFocus={event => event.currentTarget.select()}
                onChange={event => setNewCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                className="h-11 min-w-0 rounded-lg font-mono text-base tracking-widest" aria-describedby="new-room-code-help"
              />
              <Button type="submit" disabled={Boolean(busy) || newCode.length !== 4 || newCode === space.slug} variant="primary" className="h-11 px-4 text-sm">Save</Button>
              <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" disabled={Boolean(busy)} aria-label="Generate new room code" onClick={() => void run("code", () => onRotateCode())}>{busy === "code" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</Button>
            </div>
            <p id="new-room-code-help" className={styles.description}>Enter four digits. The old {customUrl ? "address" : "code"} will stop working, but members stay connected.</p>
          </form>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs text-muted-foreground">The new code replaces this address. Existing members and invitation links keep working.</p>
            <Button type="button" className="h-11 px-4 text-sm" variant="primary" disabled={Boolean(busy)} onClick={() => void run("code", () => onRotateCode())}>
              {busy === "code" && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Generate new room code
            </Button>
          </div>
        )}
        {error && <p role="alert" className={styles.error}>{error}</p>}
      </div>}

      {!editor && <section className={styles.row}>
        {customUrl ? <Link2 aria-hidden /> : <Hash aria-hidden />}
        <div className="min-w-0">
          <h3 className="text-sm font-medium">{customUrl ? "Join by address" : "Join by code"}</h3>
          <p id="room-join-status" className={styles.description}>
            {codeOpen ? `Anyone with this ${customUrl ? "address" : "code"} can join.` : "Off. Invitation links still work."}
          </p>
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
      </section>}

      {canCustomize && !editor && (
        <section className={`${styles.row} ${styles.access}`}>
          <UsersRound aria-hidden />
          <label htmlFor="room-delivery-mode" className="text-sm font-medium">Recipient access</label>
          <p id="room-delivery-description" className={styles.description}>
            {deliveryMode === "read_only" ? "Guests can view and download." : "Guests can add files and notes if allowed."}
          </p>
          <div className={styles.mode}>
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
              className="h-11 sm:h-9 cursor-pointer appearance-none rounded-lg border border-border bg-background py-1 pl-3 pr-8 text-[13px] font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60"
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

      {canCustomize && (!editor || editor === "identity") && (
        <section className={styles.setting}>
          <div className={styles.row}>
            <Link2 aria-hidden />
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Room name &amp; URL</h3>
              <p dir="auto" className={`${styles.description} truncate`}>{space.name || space.title || `Room ${space.slug}`}</p>
            </div>
            <button
              type="button" className={styles.edit} disabled={Boolean(busy)}
              aria-expanded={editor === "identity"}
              aria-label={editor === "identity" ? "Close room name and URL editor" : "Edit room name and URL"}
              onClick={() => toggleEditor("identity")}
            >
              {editor === "identity" ? "Close" : "Edit"}
            </button>
          </div>
          {editor === "identity" && (
            <div ref={panel} className={styles.panel}>
              <RoomIdentityEditor
                key={`${space.id}-${space.slug}-${space.name}`}
                space={space}
                inDialog
                onCancel={() => setEditor(null)}
                onSave={async (name, slug) => {
                  if (pending.current) throw new Error("A room update is already in progress.");
                  pending.current = true;
                  setBusy("identity");
                  try { await onIdentityChange(name, slug); setEditor(null); }
                  finally { pending.current = false; setBusy(null); }
                }}
              />
            </div>
          )}
        </section>
      )}

      {isCreator && (!editor || editingTime) && (
        <section className={styles.setting}>
          <div className={styles.row}>
            <Clock aria-hidden />
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Time limit</h3>
              <p className={styles.description}>
                {deadline ? (
                  <time dateTime={deadline}>{new Date(deadline).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
                ) : "No automatic closing"}
              </p>
              {!canCustomize && !space.is_pro && (
                <p className={styles.description}>Free rooms close after 48 hours. Pro owners can change this.</p>
              )}
            </div>
            {canCustomize && (
              <button
                type="button" className={styles.edit} disabled={Boolean(busy)}
                aria-label={editingTime ? "Close time limit editor" : "Edit time limit"}
                aria-expanded={editingTime}
                onClick={() => toggleEditor("time")}
              >
                {editingTime ? "Close" : "Edit"}
              </button>
            )}
          </div>
          {canCustomize && editingTime && (
            <div ref={panel} className={styles.panel}>
              <div role="group" aria-label="Room time limit" className={styles.choices}>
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
                      type="button"
                      disabled={Boolean(busy)}
                      aria-label={opt.label}
                      aria-pressed={active}
                      onClick={(event) => {
                        if (opt.id === "custom") return openCustomDate(event.currentTarget);
                        setTimeChoice(opt.id);
                        setError("");
                      }}
                      className={active ? styles.chosen : undefined}
                    >
                      {Icon && <Icon className={`hidden h-3 w-3 sm:block ${active ? "text-orange-500" : ""}`} />}
                      {opt.short ? (
                        <>
                          <span className="hidden min-[480px]:inline">{opt.label}</span>
                          <span className="min-[480px]:hidden">{opt.short}</span>
                        </>
                      ) : opt.label}
                    </button>
                  );
                })}
              </div>

              <div className={styles.timeActions}>
                {timeChoice === "custom" ? (
                  <>
                    {space.expires_at && (
                      <button type="button" className={styles.edit} disabled={Boolean(busy)}
                        onClick={() => void run("time", () => onAccessChange(codeOpen, null))}>
                        Remove limit
                      </button>
                    )}
                    <Button type="button" variant="outline" disabled={Boolean(busy)}
                      onClick={event => openCustomDate(event.currentTarget)}
                      className="ml-auto h-11 gap-2 rounded-xl px-3 text-xs sm:h-9">
                      <Calendar size={14} />Edit date &amp; time
                    </Button>
                  </>
                ) : timeChoice === "none" && noLimitActive ? (
                  <p className={styles.description}>This room stays open until you close it.</p>
                ) : (
                  <>
                    <p className={styles.description}>
                      {timeChoice === "none" ? "Remove the current time limit." : "The countdown starts when you apply."}
                    </p>
                    <Button type="button" variant="primary" className="h-11 min-w-20 shrink-0 px-4 text-sm sm:h-10"
                      disabled={Boolean(busy)} onClick={() => void saveDeadline()}>
                      {busy === "time" ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
                    </Button>
                  </>
                )}
              </div>
              {error && !customDateOpen && <p role="alert" className={styles.error}>{error}</p>}
              <Dialog open={customDateOpen} onOpenChange={setCustomDateOpen}>
                <DialogContent
                  onCloseAutoFocus={(event) => { event.preventDefault(); customDateTriggerRef.current?.focus({ preventScroll: true }); }}
                  className="flex max-h-[calc(100dvh-1.5rem)] max-w-[420px] flex-col gap-0 overflow-hidden rounded-[22px] bg-card p-0 [&>button:last-child]:right-2 [&>button:last-child]:top-2 [&>button:last-child]:grid [&>button:last-child]:size-11 [&>button:last-child]:place-items-center [&>button:last-child]:rounded-xl [&>button:last-child]:hover:bg-muted">
                  <DialogHeader className="shrink-0 px-4 pt-4 pr-14 text-left sm:pl-5">
                    <DialogTitle className="flex items-center gap-2 text-lg"><Calendar className="h-4 w-4 text-orange-500" />Custom time limit</DialogTitle>
                    <DialogDescription className="sr-only">Choose when this room closes, in your local time.</DialogDescription>
                  </DialogHeader>
                  <div className="min-h-0 overflow-y-auto overscroll-contain p-4 [scrollbar-width:thin] sm:p-5">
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

      {error && !editingCode && !editingTime && !customDateOpen && !confirmRevoke && <p role="alert" className={styles.error}>{error}</p>}

      {isCreator && !editor && (
        <details
          className={`group ${styles.advanced}`}
          onToggle={(event) => {
            if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "nearest" });
          }}
        >
          <summary className={styles.summary}>
            <ShieldCheck className="size-4 text-muted-foreground" />Advanced access
            <span className="ml-auto grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors">
              <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
            </span>
          </summary>
          <div className={styles.danger}>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Remove everyone else and disable the current link and {customUrl ? "address" : "code"}.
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
                  className="h-11 shrink-0 gap-2 sm:h-10 rounded-xl border-red-200 bg-transparent px-3 text-[13px] text-red-700 hover:bg-red-50 hover:text-red-800 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-400/10 dark:hover:text-red-200"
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
