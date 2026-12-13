import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { getAuth } from "@/lib/auth";
import { bootstrapWoffSession } from "@/lib/auth/request";
import { commitWoffCookies, readWoffSession } from "@/lib/auth/session";

function supabaseForUser(userId: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Supabase data access is not configured.");

  let token: Promise<string> | undefined;
  return createClient(url, anonKey, {
    accessToken: async () => {
      if (!userId) return null;
      token ??= getAuth().api.signJWT({
        body: { payload: { sub: userId, role: "authenticated" } },
      }).then(({ token }) => token);
      return token;
    },
  });
}

export const createServerSupabaseClient = cache(async () => {
  const session = await readWoffSession();
  return supabaseForUser(session?.user.id ?? null);
});

export const requireAnonymousUser = cache(async () => {
  let session = await readWoffSession();
  if (!session) {
    // Direct server actions such as note creation can start from a public page.
    const prepared = await bootstrapWoffSession(await headers(), true, true);
    session = await getAuth().api.getSession({ headers: prepared.headers, query: { disableRefresh: true } });
    await commitWoffCookies(prepared.setCookies);
  }
  if (!session) throw new Error("Woff could not prepare your session. Refresh to try again.");
  return { supabase: supabaseForUser(session.user.id), user: session.user };
});
