"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicCardClass } from "@/components/public-page-shell";
import { rememberSpaceOwnership } from "@/lib/space-recovery";
import { completeRoomTransfer, previewRoomTransfer } from "./actions";

export function RoomTransferForm() {
  const [hash, setHash] = useState("");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewRoomTransfer>>>();
  const [completed, setCompleted] = useState<Awaited<ReturnType<typeof completeRoomTransfer>>>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      if (preview) {
        const result = await completeRoomTransfer(preview.approvalId, hash);
        rememberSpaceOwnership({ ...result.space, recovery_key: result.recoveryKey });
        setCompleted(result);
        setHash("");
      } else {
        setPreview(await previewRoomTransfer(hash));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (completed) {
    return (
      <section className={`${publicCardClass} space-y-4`}>
        <h2 className="text-lg font-semibold">Room transferred</h2>
        <p className="text-sm text-muted-foreground">Save the new recovery key somewhere private.</p>
        <Input
          readOnly
          aria-label="New recovery key"
          value={completed.recoveryKey}
          onFocus={(event) => event.currentTarget.select()}
          className="font-mono"
        />
        <Button asChild variant="primary"><Link href={`/${completed.space.slug}`}>Open room</Link></Button>
      </section>
    );
  }

  return (
    <form className={`${publicCardClass} space-y-5`} onSubmit={submit} aria-busy={pending}>
      {preview ? (
        <div className="space-y-2">
          <h2 className="break-all text-xl font-semibold">Transfer /{preview.slug} to your account?</h2>
          <p className="break-all text-sm text-muted-foreground">Approval {preview.caseReference}</p>
          <p className="text-sm text-muted-foreground">
            This replaces the recovery key, closes code joining, and ends access for the previous owner and recipients.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="recovery-hash" className="text-sm font-medium">Recovery hash</label>
          <Input
            id="recovery-hash"
            type="password"
            autoComplete="off"
            spellCheck={false}
            maxLength={68}
            value={hash}
            onChange={(event) => setHash(event.currentTarget.value)}
            disabled={pending}
          />
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {preview && <Button type="button" variant="outline" disabled={pending} onClick={() => {
          setPreview(undefined);
          setHash("");
          setError("");
        }}>Cancel</Button>}
        <Button type="submit" variant="primary" disabled={!hash.trim() || pending}>
          {preview ? (pending ? "Transferring…" : "Confirm transfer") : (pending ? "Looking up…" : "Find room")}
        </Button>
      </div>
    </form>
  );
}
