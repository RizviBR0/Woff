"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { recoverSpace, createRoomInvitation } from "@/lib/actions";
import { rememberSpaceOwnership } from "@/lib/space-recovery";
import { publicCardClass } from "@/components/public-page-shell";
import { isValidRoomSlug, normalizeRoomSlug, ROOM_SLUG_MAX_LENGTH } from "@/lib/room-slug";

export function RecoveryForm() {
  const [code, setCode] = useState("");
  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const roomSlug = normalizeRoomSlug(code);
  const canSubmit = !busy && isValidRoomSlug(roomSlug) && [20, 32].includes(key.length);
  const router = useRouter();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setShowKey(false);
    setBusy(true);
    try {
      const recovered = await recoverSpace(roomSlug, key);
      if (!recovered) throw new Error("The room or recovery key is invalid, or the room has expired.");
      rememberSpaceOwnership({ ...recovered.space, recovery_key: recovered.recovery_key });
      const invitation = await createRoomInvitation(recovered.space.id).catch(() => null);
      if (invitation) rememberSpaceOwnership({ ...recovered.space, invite_token: invitation.token });
      toast.success("Ownership recovered. Save the replacement recovery key from Settings.");
      router.push(`/${recovered.space.slug}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to recover room");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={`${publicCardClass} space-y-6`} onSubmit={handleSubmit}>
      <div>
        <label htmlFor="room-name" className="block text-sm font-medium">Room code or URL name</label>
        <Input
          id="room-name"
          value={code}
          maxLength={ROOM_SLUG_MAX_LENGTH}
          onChange={(event) => setCode(event.target.value.toLowerCase())}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="1234 or your-name"
          disabled={busy}
          className="mt-2 h-12 rounded-lg bg-card text-base shadow-none"
        />
      </div>
      <div>
        <label htmlFor="recovery-key" className="block text-sm font-medium">Recovery key</label>
        <div className="relative mt-2">
          <Input
            id="recovery-key"
            type={showKey ? "text" : "password"}
            aria-describedby="recovery-hint"
            value={key}
            maxLength={32}
            onChange={(event) => setKey(event.target.value.trim().toUpperCase())}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            className="h-12 rounded-lg bg-card pr-12 text-base shadow-none"
          />
          <Button
            type="button"
            aria-label={showKey ? "Hide recovery key" : "Show recovery key"}
            variant="ghost"
            size="icon"
            disabled={busy}
            onClick={() => setShowKey(!showKey)}
            className="absolute right-0.5 top-0.5 h-11 w-11 text-muted-foreground"
          >
            {showKey ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </div>
        <p id="recovery-hint" className="mt-3 text-sm leading-6 text-muted-foreground">
          This key grants ownership. Woff replaces it after recovery. Save the new key somewhere private.
        </p>
      </div>
      <Button variant="primary" className="w-full sm:w-auto" disabled={!canSubmit} type="submit">
        {busy ? "Recovering…" : "Recover ownership"}
      </Button>
    </form>
  );
}
