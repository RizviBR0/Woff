import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvitedRoom, InvitedNote } from "@/components/invitation-content";
import { requireAnonymousUser } from "@/lib/supabase";
import { displayNameForDevice } from "@/lib/display-name";
import { getInvitedNote, getNote } from "@/lib/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Room invitation – Woff" }, robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };

export default async function InvitationPage({ params, searchParams }: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ note?: string | string[] }>;
}) {
  const { token } = await params;
  const { note: rawNoteSlug } = await searchParams;
  if (Array.isArray(rawNoteSlug)) notFound();
  const noteSlug = rawNoteSlug;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  if (noteSlug !== undefined && !/^[a-zA-Z0-9_-]{1,128}$/.test(noteSlug)) notFound();
  const { supabase, user } = await requireAnonymousUser();
  const displayName = displayNameForDevice(user.id);
  const grant = { p_token: token, p_display_name: displayName };
  if (process.env.NEXT_PUBLIC_WOFF_FAST_RPC === "true") {
    if (noteSlug) {
      const result = await getInvitedNote(noteSlug, token);
      if (!result) notFound();
      return <div className="min-h-screen bg-background">
        <InvitedNote noteSlug={noteSlug} initialNote={result.note}
          invitation={{ space: result.room, token }} />
      </div>;
    }
    const { data, error } = await supabase.rpc("open_invited_room", grant);
    if (error || !data?.space) notFound();
    return <InvitedRoom space={{ ...data.space, invite_token: token }} initialEntries={data.entries || []}
      currentDeviceId={user.id} currentDisplayName={displayName} />;
  }
  const { data: room, error } = await supabase.rpc("join_room_invitation", grant);
  if (error || !room?.id) notFound();
  if (noteSlug) {
    const note = await getNote(noteSlug);
    if (!note || note.space_id !== room.id || note.is_locked) notFound();
    return <div className="min-h-screen bg-background">
      <InvitedNote noteSlug={noteSlug} initialNote={note}
        invitation={{ space: { id: room.id, slug: room.slug, access_version: room.access_version }, token }} />
    </div>;
  }
  const { data: opened } = await supabase.rpc("open_space", { p_slug: room.slug, p_display_name: displayName });
  if (opened?.space?.id !== room.id) notFound();
  return <InvitedRoom space={{ ...opened.space, invite_token: token }} initialEntries={opened.entries || []} currentDeviceId={user.id} currentDisplayName={displayName} />;
}
