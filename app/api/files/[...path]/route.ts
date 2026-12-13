import { after, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAnonymousUser } from "@/lib/supabase";
import { canUseBoundedStorageRedirect } from "@/lib/storage-cache";

export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  if (
    !path?.length ||
    path.some(
      (part) =>
        !part ||
        part === "." ||
        part === ".." ||
        part.includes("/") ||
        part.includes("\\") ||
        part.includes("\0"),
    )
  ) {
    return NextResponse.json(
      { error: "Invalid path" },
      { status: 400, headers: PRIVATE_HEADERS },
    );
  }
  const objectPath = path.join("/");
  // Only successful authorized responses expose durations. Never include object
  // paths, user data, tokens or SQL in these labels.
  const started = performance.now();
  const { supabase } = await requireAnonymousUser();
  const sessionReady = performance.now();
  // RLS includes room expiry, revoked invitation grants and note privacy.
  // Embed entry and space in one query to avoid a second database round trip.
  const { data: asset } = await supabase
    .from("assets")
    .select(
      "mime, entry:entries!inner(space_id, expires_at, space:spaces!inner(expires_at, last_activity_at))",
    )
    .eq("bucket_key", objectPath)
    .maybeSingle();
  const lookupReady = performance.now();
  const entry = asset?.entry as unknown as {
    space_id: string;
    expires_at?: string | null;
    space?: {
      expires_at?: string | null;
      last_activity_at?: string | null;
    } | null;
  } | null;
  const space = entry?.space ?? null;
  if (!asset || !entry || !space || entry.space_id !== path[0]) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: PRIVATE_HEADERS },
    );
  }
  const roomDeadline = space.expires_at ? Date.parse(space.expires_at) : Infinity;
  const deadline = Math.min(
    roomDeadline,
    entry.expires_at ? Date.parse(entry.expires_at) : Infinity,
  );
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey)
    return NextResponse.json(
      { error: "File delivery is not configured." },
      { status: 503, headers: PRIVATE_HEADERS },
    );
  // Browser roles cannot mint arbitrary-lived Storage links. User RLS above
  // authorizes this exact asset before the server issues a bounded capability.
  const storageAdmin = createClient(
    supabaseUrl,
    serviceKey,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const download = new URL(request.url).searchParams.get("download");
  const safeInline =
    /^(image\/(png|jpeg|gif|webp|avif)|application\/pdf|audio\/(mpeg|ogg|wav)|video\/(mp4|webm|quicktime|ogg|x-m4v))$/i.test(
      asset.mime || "",
    );
  const filename = (download || path[path.length - 1])
    .replace(/[\r\n\x00-\x1f/\\]/g, "_");
  const boundedFilename = Array.from(filename).slice(0, 240).join("");
  if (download !== null)
    after(async () => {
      try {
        await supabase.rpc("record_room_event", {
          p_space_id: entry.space_id,
          p_event: "download_initiated",
        });
      } catch {
        // Metrics must not interrupt file delivery.
      }
    });
  const { data: info, error: infoError } = await storageAdmin.storage.from("files").info(objectPath);
  const infoReady = performance.now();
  const timings = () => [
    `session;dur=${Math.round(sessionReady - started)}`,
    `asset;dur=${Math.round(lookupReady - sessionReady)}`,
    `metadata;dur=${Math.round(infoReady - lookupReady)}`,
    `delivery;dur=${Math.round(performance.now() - infoReady)}`,
  ].join(", ");
  const seconds = Math.min(60, Math.floor((deadline - Date.now()) / 1000));
  if (infoError || !info || !Number.isFinite(seconds) || seconds < 1)
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: PRIVATE_HEADERS },
    );

  if (!canUseBoundedStorageRedirect(info.cacheControl)) {
    // Legacy or externally uploaded files may have a long CDN/browser TTL.
    // Never expose another signed capability for those objects. Stream through
    // this authenticated route without buffering the file or forwarding keys.
    const headers: Record<string, string> = {
      Authorization: `Bearer ${serviceKey}`, apikey: serviceKey,
    };
    const range = request.headers.get("range");
    if (range && /^bytes=\d*-\d*$/.test(range)) headers.Range = range;
    let upstream: Response;
    try {
      upstream = await fetch(
        `${supabaseUrl}/storage/v1/object/authenticated/files/${path.map(encodeURIComponent).join("/")}`,
        { headers, cache: "no-store", redirect: "error", signal: request.signal },
      );
    } catch {
      return NextResponse.json(
        { error: "File delivery is temporarily unavailable" },
        { status: 503, headers: PRIVATE_HEADERS },
      );
    }
    if (!upstream.ok && upstream.status !== 416)
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    const responseHeaders = new Headers({
      ...PRIVATE_HEADERS,
      "Content-Type": safeInline ? asset.mime : "application/octet-stream",
    });
    for (const header of ["content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }
    if (download !== null || !safeInline) responseHeaders.set("Content-Disposition",
      `attachment; filename="${boundedFilename.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(boundedFilename).replace(/'/g, "%27")}`);
    responseHeaders.set("Server-Timing", timings());
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  }
  const { data, error } = await storageAdmin.storage.from("files").createSignedUrl(objectPath, seconds);
  if (error || !data?.signedUrl || deadline <= Date.now())
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: PRIVATE_HEADERS },
    );
  const signedUrl = new URL(data.signedUrl);
  if (download !== null || !safeInline) signedUrl.searchParams.set("download", boundedFilename);
  // Transfer bytes directly from Storage; avoid a second server hop and support Range downloads.
  return NextResponse.redirect(signedUrl, { headers: { ...PRIVATE_HEADERS, "Server-Timing": timings() } });
}
