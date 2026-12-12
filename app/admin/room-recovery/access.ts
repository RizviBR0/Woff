import "server-only";
import { isVerifiedSender } from "@/lib/account-helpers";
import { readWoffSession } from "@/lib/auth/session";

export async function getRoomRecoveryAccess() {
  const email = process.env.WOFF_ROOM_RECOVERY_ADMIN_EMAIL?.trim().toLowerCase();
  const userId = process.env.WOFF_ROOM_RECOVERY_ADMIN_USER_ID?.trim();
  if (!email || !userId) return "disabled";

  const session = await readWoffSession();
  if (!session || session.user.isAnonymous === true) return "sign-in";
  const user = session.user;
  if (!isVerifiedSender(user) || user.id !== userId || user.email.toLowerCase() !== email) return "disabled";
  return "allowed";
}
