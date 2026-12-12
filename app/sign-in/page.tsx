import type { Metadata } from "next";
import { AuthPage, type AuthPageParams } from "@/components/account/auth-page";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<AuthPageParams>;
}) {
  return <AuthPage mode="existing" params={await searchParams} />;
}
