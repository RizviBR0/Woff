import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { cleanupExpiredContent } from "@/supabase/functions/_shared/storage-cleanup";

export const dynamic = "force-dynamic";

function matchesBearerSecret(authHeader: string | null, secret: string): boolean {
  if (!authHeader) return false;
  const expected = createHash("sha256").update(`Bearer ${secret}`, "utf8").digest();
  const actual = createHash("sha256").update(authHeader, "utf8").digest();
  return timingSafeEqual(expected, actual);
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  // Fail closed: an unset secret must never turn this into a public admin route.
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 },
    );
  }
  if (!matchesBearerSecret(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    return NextResponse.json(
      { error: "Cleanup database configuration is unavailable" },
      { status: 503 }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await cleanupExpiredContent(supabaseAdmin);
  if (result.failedOperationCount) {
    console.error("Storage cleanup incomplete; queued work will be retried.");
  }
  return NextResponse.json(result, { status: result.failedOperationCount ? 503 : 200 });
}
