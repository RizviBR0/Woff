import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { EMAIL_LINK_COOKIE, readEmailLink } from "@/lib/auth/email-link";
import { confirmEmailLink } from "./actions";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function ConfirmEmailPage() {
  if (!readEmailLink((await cookies()).get(EMAIL_LINK_COOKIE)?.value)) redirect("/sign-in?error=link");
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-md rounded-[24px] border bg-card p-8 shadow-xl">
        <h1 className="text-2xl font-bold">Confirm your email</h1>
        <p className="my-5 text-sm text-muted-foreground">
          Continue to verify your sender account. Use the browser where you
          requested this link to recover its rooms.
        </p>
        <form action={confirmEmailLink}>
          <Button variant="primary" type="submit" className="w-full">Confirm and continue</Button>
        </form>
      </div>
    </main>
  );
}
