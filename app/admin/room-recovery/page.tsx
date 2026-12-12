import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PublicPageShell } from "@/components/public-page-shell";
import { getRoomRecoveryAccess } from "./access";
import { RoomTransferForm } from "./room-transfer-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Transfer room ownership",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function RoomRecoveryAdminPage() {
  const access = await getRoomRecoveryAccess();
  if (access === "sign-in") redirect("/sign-in?next=%2Fadmin%2Froom-recovery");
  if (access !== "allowed") notFound();

  return (
    <PublicPageShell
      narrow
      title="Transfer room ownership"
      description="Find an active room by its recovery hash, then confirm the ownership transfer."
    >
      <RoomTransferForm />
    </PublicPageShell>
  );
}
