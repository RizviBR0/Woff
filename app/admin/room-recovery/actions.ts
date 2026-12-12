"use server";

import type { Space } from "@/lib/actions";
import { createServerSupabaseClient } from "@/lib/supabase";
import { getRoomRecoveryAccess } from "./access";

type TransferPreview = {
  approvalId: string;
  slug: string;
  caseReference: string;
};
type CompletedTransfer = { space: Space; recoveryKey: string };

function parseHash(value: string) {
  const hex = value.trim().toLowerCase().replace(/^\\x/, "");
  if (!/^[a-f0-9]{64}$/.test(hex)) throw new Error("Enter the full recovery hash from Supabase.");
  return hex;
}

async function requireRoomRecoveryAccess() {
  if (await getRoomRecoveryAccess() !== "allowed") throw new Error("Room recovery is unavailable.");
  return createServerSupabaseClient();
}

export async function previewRoomTransfer(hash: string): Promise<TransferPreview> {
  const supabase = await requireRoomRecoveryAccess();
  const { data, error } = await supabase.rpc("preview_approved_room_transfer", { p_hash: parseHash(hash) });
  if (error) throw new Error("Room lookup is unavailable. Try again.");
  if (!data) throw new Error("No active transfer approval matches this room and account.");
  return data as TransferPreview;
}

export async function completeRoomTransfer(id: string, hash: string): Promise<CompletedTransfer> {
  const supabase = await requireRoomRecoveryAccess();
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    throw new Error("Look up the room again before transferring it.");
  }
  const { data, error } = await supabase.rpc("complete_approved_room_transfer", {
    p_approval_id: id,
    p_hash: parseHash(hash),
  });
  if (error) throw new Error("Could not transfer the room. Try again.");
  if (!data) throw new Error("This approval is no longer active. Check it in Supabase.");
  return data as CompletedTransfer;
}
