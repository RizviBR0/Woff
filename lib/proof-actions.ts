"use server";
import { readWoffSession } from "@/lib/auth/session";
import { isVerifiedSender } from "@/lib/account-helpers";
import { getLaunchConfig } from "@/lib/launch-config";
import { authDatabase } from "@/lib/auth";
import { validateOrder, type Order, type Queue } from "./proof";

type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };
const failure = (error: string) => ({ ok: false as const, error });
const idPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const messages: Record<string, string> = {
  "Order unavailable": "This order expired or is no longer available.",
  "Version changed": "This order changed. Reopen it from the queue.",
  "Active order limit reached":
    "Close a completed job or Pro room to free a slot.",
  "Order allowance reached":
    "No new orders left. Refresh the queue to check your plan.",
  "Storage quota exceeded": "Your storage is full. Free space before sending.",
  "Printing on hold":
    "Printing is on hold. Reopen the order for its current status.",
  "Pause before revising": "This revision is already sent. Refresh your queue.",
};
type OwnerOp =
  "get" | "list" | "create" | "pause" | "close" | "send" | "export";
export async function ownerProof(
  op: OwnerOp,
  id?: string,
  version?: number,
  input?: unknown,
): Promise<Outcome<Order | Queue | null>> {
  try {
    const session = await readWoffSession();
    if (
      !session ||
      !isVerifiedSender(session.user) ||
      !getLaunchConfig().accountsEnabled
    )
      return op === "list"
        ? { ok: true, value: null }
        : failure("Sign in with a verified email first.");
    if (
      !["get", "list", "create", "pause", "close", "send", "export"].includes(
        op,
      ) ||
      (op !== "list" && (typeof id !== "string" || !idPattern.test(id))) ||
      (version !== undefined && !Number.isSafeInteger(version))
    )
      return failure("Invalid order.");
    const writing = op === "create" || op === "send";
    const data = writing ? validateOrder(input) : null;
    if (writing && !data)
      return failure("Check the design and roster details.");
    const result = await authDatabase().query(
      "select woff_auth.proof_owner($1,$2,$3,$4,$5) as value",
      [session.user.id, op, id ?? null, version ?? null, data],
    );
    return { ok: true, value: result.rows[0].value };
  } catch (e) {
    return failure(
      (e instanceof Error && messages[e.message]) ||
        "Unable to load or save this order. Refresh the queue and try again.",
    );
  }
}
type Status = { ready: boolean; version: number | null; id: string | null };
export async function guestProof(
  secret: string,
  op: "status" | "review" | "approve" | "changes",
  version?: number,
  response?: string,
): Promise<Outcome<Order | Status>> {
  if (
    typeof secret !== "string" ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    !["status", "review", "approve", "changes"].includes(op) ||
    (op !== "review" && (!Number.isSafeInteger(version) || Number(version) < 1))
  )
    return failure("This link is invalid.");
  const message = typeof response === "string" ? response.trim() : "";
  if (
    (op === "approve" || op === "changes") &&
    (!message || message.length > (op === "approve" ? 64 : 500))
  )
    return failure("Check the name or change request.");
  try {
    const result = await authDatabase().query(
      "select woff_auth.proof_guest($1,$2,$3,$4) as value",
      [secret, op, version ?? null, message],
    );
    return { ok: true, value: result.rows[0].value };
  } catch (e) {
    return failure(
      e instanceof Error && e.message === "Review closed"
        ? "This version already has a decision. Refresh to see the latest result."
        : "This link is unavailable. Check your connection or ask the shop for the latest link.",
    );
  }
}
