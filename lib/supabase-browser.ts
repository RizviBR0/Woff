"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { joinAfterAuth } from "./connection-refresh";
import { parseJwtPayload } from "./jwt";

let client: SupabaseClient | undefined;
let cachedToken: { value: string; expiresAt: number } | undefined;
let pendingToken: Promise<string | null> | undefined;

export async function getBrowserDataToken() {
  if (typeof window === "undefined") return null;
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30000) return cachedToken.value;

  pendingToken ??= fetch("/api/auth/token", { cache: "no-store", credentials: "same-origin" })
    .then(async (response) => {
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error("Woff could not verify your session.");
      const { token } = await response.json();
      const expiry = typeof token === "string" ? parseJwtPayload(token)?.exp : undefined;
      if (typeof expiry !== "number" || expiry * 1000 <= Date.now()) {
        throw new Error("Woff could not verify your session.");
      }
      cachedToken = { value: token, expiresAt: expiry * 1000 };
      return token as string;
    })
    .finally(() => { pendingToken = undefined; });
  return pendingToken;
}

export async function authorizeUpload(request: { setHeader(name: string, value: string): void }) {
  const token = await getBrowserDataToken();
  if (!token) throw new Error("Your session expired. Refresh and retry.");
  request.setHeader("Authorization", `Bearer ${token}`);
}

export function createClientSupabaseClient() {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Supabase data access is not configured.");

  client = createClient(url, anonKey, {
    accessToken: getBrowserDataToken,
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return client;
}

// Create the client on use. Warming a room bundle can happen before the
// create action has returned the new session cookie.
export function subscribeWithSession(
  channel: ReturnType<SupabaseClient["channel"]>,
  onStatus: (status: string) => void,
) {
  return joinAfterAuth(
    async () => {
      if (!await getBrowserDataToken()) throw new Error("Session unavailable");
      // Use the existing provider so the SDK can keep refreshing short-lived tokens.
      await createClientSupabaseClient().realtime.setAuth();
    },
    () => channel.subscribe(onStatus),
    () => onStatus("CHANNEL_ERROR"),
  );
}
