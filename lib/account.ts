import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase";
import { getLaunchConfig } from "@/lib/launch-config";
import { isVerifiedSender } from "@/lib/account-helpers";
import { readWoffSession } from "@/lib/auth/session";
export type SenderAccount = {
  user_id: string;
  plan: "free" | "pro";
  status: string;
  is_pro: boolean;
  pro_until?: string | null;
  paid_through?: string | null;
  grace_until?: string | null;
  customer_id?: string | null;
  subscription_id?: string | null;
  billing_capacity_reserved?: boolean;
  storage_used_bytes: number;
  reserved_bytes?: number;
  storage_limit_bytes: number;
  active_room_count: number;
  active_room_limit: number;
};

export async function getAccountContext() {
  if (!getLaunchConfig().accountsEnabled)
    return { user: null, account: null, available: false };
  try {
    const session = await readWoffSession();
    const user = session?.user ?? null;
    if (!user || !isVerifiedSender(user))
      return { user, account: null, available: true };
    const supabase = await createServerSupabaseClient();
    if (process.env.NEXT_PUBLIC_WOFF_FAST_RPC === "true") {
      const { data, error } = await supabase.rpc("load_sender", { p_dashboard: false });
      return { user, account: error ? null : (data as SenderAccount), available: !error && !!data };
    }
    const { error: ensureError } = await supabase.rpc("ensure_sender_account");
    if (ensureError) return { user, account: null, available: false };
    const { data, error } = await supabase.rpc("get_sender_account");
    return { user, account: error ? null : (data as SenderAccount), available: !error };
  } catch {
    return { user: null, account: null, available: false };
  }
}

export async function requireVerifiedSender() {
  const session = await readWoffSession();
  if (!session || !isVerifiedSender(session.user) || !getLaunchConfig().accountsEnabled)
    throw new Error("Verify your email before continuing.");
  return { supabase: await createServerSupabaseClient(), user: session.user };
}
