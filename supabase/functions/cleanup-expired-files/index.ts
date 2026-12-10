import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { cleanupExpiredContent } from "../_shared/storage-cleanup.ts";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function getAdminKey() {
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");

  if (secretKeys) {
    try {
      const keys = JSON.parse(secretKeys) as Record<string, unknown>;
      if (typeof keys.default === "string" && keys.default.length > 0) {
        return keys.default;
      }
    } catch {
      // Fall back to the legacy service-role key during API key migrations.
    }
  }

  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const cleanupSecret = request.headers.get("x-woff-cleanup-secret") ?? "";
  if (cleanupSecret.length < 32 || cleanupSecret.length > 256) {
    return json({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const adminKey = getAdminKey();
  if (!supabaseUrl || !adminKey) {
    console.error("Supabase admin environment is unavailable");
    return json({ error: "Cleanup service unavailable" }, 503);
  }

  const admin = createClient(supabaseUrl, adminKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: isAuthorized, error: authorizationError } = await admin.rpc(
    "validate_extension_cleanup_secret",
    { p_secret: cleanupSecret },
  );

  if (authorizationError) {
    console.error("Cleanup authorization failed", authorizationError.message);
    return json({ error: "Cleanup service unavailable" }, 503);
  }
  if (isAuthorized !== true) {
    return json({ error: "Unauthorized" }, 401);
  }

  const result = await cleanupExpiredContent(admin);
  const ok = result.failedOperationCount === 0;
  if (!ok) {
    console.error("Storage cleanup incomplete", result.failedOperationCount, result.failedRoomCount, result.failedObjectCount);
  }
  return json({ ok, ...result }, ok ? 200 : 503);
});
