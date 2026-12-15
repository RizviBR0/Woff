"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ChevronDown, CircleHelp, ClipboardCheck, FileText, LogOut, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { saveHandoffTemplate, type HandoffTemplate } from "@/lib/dashboard-actions";
import { SettingsFields } from "./settings-fields";
import styles from "./dashboard.module.css";

const defaults: HandoffTemplate = {
  name: "",
  welcome_text: "",
  delivery_mode: "read_only",
  retention_days: 7,
};

type ProfileProps = {
  name: string;
  email: string;
  template: Partial<HandoffTemplate> | null;
};

export function DashboardProfile({ name, email, template }: ProfileProps) {
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState({ ...defaults, ...template });
  const [draft, setDraft] = useState(saved);
  const changed = (Object.keys(defaults) as (keyof HandoffTemplate)[]).some(key => draft[key] !== saved[key]);
  const displayName = name.trim() && !name.includes("@") ? name.trim() : "";
  const initials = (displayName || email.split("@")[0] || "W").split(/[\s._-]+/)
    .filter(Boolean).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();

  async function save() {
    setSaving(true);
    try {
      const updated = await saveHandoffTemplate(draft);
      setSaved(updated);
      setDraft(updated);
      toast.success("Client handoff defaults saved");
    } catch {
      toast.error("Couldn’t save your defaults. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button ref={trigger} type="button" className={styles.profile} aria-label="Profile menu">
            <span>{initials}</span>
            <ChevronDown size={14} aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={10} collisionPadding={12} className="w-64 rounded-2xl p-1.5 shadow-xl">
          <DropdownMenuLabel className="px-3 py-2.5">
            {displayName && <div className="truncate">{displayName}</div>}
            <div className="truncate text-xs font-normal text-muted-foreground" title={email}>{email}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className={styles.menuItem}>
            <Link href="/account"><Settings2 size={16} aria-hidden />Account settings</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={styles.menuItem}>
            <Link href="/pricing/proof"><ClipboardCheck size={16} aria-hidden />Order approvals</Link>
          </DropdownMenuItem>
          {template && (
            <DropdownMenuItem className={styles.menuItem} onSelect={() => { setDraft(saved); setOpen(true); }}>
              <FileText size={16} aria-hidden />New client handoff…
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild className={styles.menuItem}>
            <Link href="/help"><CircleHelp size={16} aria-hidden />Help</Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <form method="post" action="/api/auth/sign-out">
            <DropdownMenuItem asChild className={styles.menuItem}>
              <button type="submit"><LogOut size={16} aria-hidden />Sign out</button>
            </DropdownMenuItem>
          </form>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
        <DialogContent
          className="max-h-[90dvh] gap-5 overflow-y-auto rounded-2xl bg-card p-5 sm:p-7"
          onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }}
        >
          <div>
            <DialogTitle className="text-xl tracking-tight">New client handoff</DialogTitle>
            <DialogDescription className="mt-2 leading-relaxed">
              Create a room with an editable note for files, feedback and next steps. Saved settings apply to future handoffs only.
            </DialogDescription>
          </div>
          <fieldset disabled={saving} className="min-w-0">
            <SettingsFields value={draft} onChange={setDraft} template />
          </fieldset>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-5">
            {changed ? (
              <>
                <Button variant="ghost" disabled={saving} onClick={() => setDraft(saved)}>Undo changes</Button>
                <Button variant="primary" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save defaults"}</Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button variant="primary" onClick={() => router.push("/new?template=project-handoff")}>Create handoff</Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
