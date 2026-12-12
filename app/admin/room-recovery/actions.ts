"use server";

import type { Space } from "@/lib/actions";
import { createServerSupabaseClient } from "@/lib/supabase";
import { getRoomRecoveryAccess } from "./access";

export type TransferPreview = {
  approvalId: string;
  slug: string;
  caseReference: string;
};
export type CompletedTransfer = { space: Space; recoveryKey: string };

type TransferResult<T> = { ok: true; data: T } | { ok: false; message: string };
type TransferRpc = "preview_approved_room_transfer" | "complete_approved_room_transfer";

function parseHash(value: unknown) {
  if (typeof value !== "string") return null;
  return /^(?:\\x)?([a-f0-9]{64})$/i.exec(value.trim())?.[1].toLowerCase() ?? null;
}

async function runTransferRpc<T>(
  rpc: TransferRpc,
  params: { p_hash: string; p_approval_id?: string },
  noApprovalMessage: string,
  unavailableMessage: string,
): Promise<TransferResult<T>> {
  try {
    if (await getRoomRecoveryAccess() !== "allowed") {
      return { ok: false, message: "Sign in with the configured admin account to continue." };
    }
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc(rpc, params);
    if (error) {
      console.error("Room recovery database request failed", rpc, error.code);
      return { ok: false, message: unavailableMessage };
    }
    if (!data) return { ok: false, message: noApprovalMessage };
    return { ok: true, data: data as T };
  } catch {
    console.error("Room recovery request failed", rpc);
    return { ok: false, message: unavailableMessage };
  }
}

export async function previewRoomTransfer(hash: string): Promise<TransferResult<TransferPreview>> {
  const hex = parseHash(hash);
  if (!hex) return { ok: false, message: "Enter the full recovery hash from Supabase." };
  return runTransferRpc(
    "preview_approved_room_transfer",
    { p_hash: hex },
    "No active transfer approval matches this hash and account. Check that the room is active and the approval is still valid.",
    "Room lookup is unavailable right now. Try again.",
  );
}

export async function completeRoomTransfer(id: string, hash: string): Promise<TransferResult<CompletedTransfer>> {
  const hex = parseHash(hash);
  if (!hex || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    return { ok: false, message: "Look up the room again before transferring it." };
  }
  return runTransferRpc(
    "complete_approved_room_transfer",
    { p_approval_id: id, p_hash: hex },
    "This transfer approval is unavailable. Check it in Supabase, then look up the room again.",
    "Woff couldn’t confirm the transfer. Check the room before retrying.",
  );
}
