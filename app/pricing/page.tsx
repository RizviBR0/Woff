import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { getLaunchConfig, GIB, MIB } from "@/lib/launch-config";
import {
  PublicPageShell,
  publicCardClass,
  publicHeadingClass,
  publicLinkClass,
  publicPrimaryLinkClass,
} from "@/components/public-page-shell";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing and Sharing Limits",
  description: "Share free or get jersey orders approved. Three orders free, then $8/month for 20 new orders.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  const config = getLaunchConfig();
  const uploadLimit = `${config.maxFileBytes / MIB} MiB per file, ${config.maxBatchFiles} files per upload`;
  const plans = [
    {
      name: "Free",
      amount: "$0",
      unit: "No account required",
      items: [
        "Free roster checker and three orders for review with a verified account",
        "Rooms and files available for 48 hours",
        "A random four-digit room code",
        "Text, files, images, rich notes, and drawings",
        uploadLimit,
        `${config.freeRoomBytes / MIB} MiB per room, ${config.freeOwnerBytes / MIB} MiB per signed-in owner`,
      ],
      href: "/new",
      action: "Start sharing free",
    },
    {
      name: "Woff Pro",
      amount: `$${config.proPriceUsd}`,
      unit: "USD per month, plus applicable tax",
      items: [
        "20 new orders per billing month with revisions included",
        "Review links, approval records and Excel and PDF print sheets",
        "Reuse artwork and sizes across team orders",
        "Set room deadlines or leave a room open",
        "Choose room names, URLs, and four-digit codes",
        "Add welcome instructions and share read-only rooms",
        "Save one room template for repeat handoffs",
        uploadLimit,
        `${config.proOwnerBytes / GIB} GiB per sender, up to ${config.maxProRooms} active Pro rooms and orders combined`,
      ],
      href: "/checkout",
      action: config.checkoutEnabled ? "Review Pro and continue" : "Explore Pro",
    },
  ];

  return (
    <PublicPageShell
      title="Plans and sharing limits"
      description="Share for free or get a team order approved before you print. Reviewers never need an account."
    >
      <p className="mb-8 max-w-3xl leading-7">
        <Link className={publicLinkClass} href="/pricing/proof">Check a team roster</Link> or try the first three orders free per verified shop account. Creating a review link counts once. Orders expire 30 days after the first send, including revisions. Ordinary free rooms still expire after 48 hours.
      </p>
      {config.checkoutEnabled && config.testPayments && <p className="mb-6">Checkout is in test mode. No real payments are taken.</p>}
      {!config.checkoutEnabled && (
        <p className="mb-8 max-w-3xl border-l-2 border-[#ff5a00] pl-4 text-sm leading-6 text-muted-foreground">
          <strong className="font-semibold text-foreground">Pro checkout is not open.</strong>{" "}
          The Pro features and limits below describe the planned monthly pilot.
          You can still create a free room or contact us about the pilot.
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        {plans.map((plan) => (
          <section key={plan.name} className={`${publicCardClass} flex flex-col`}>
            <h2 className="text-lg font-semibold tracking-tight">{plan.name}</h2>
            <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-2 border-b pb-6">
              <span className="text-5xl font-semibold tracking-[-0.055em]">{plan.amount}</span>
              <span className="text-sm text-muted-foreground">{plan.unit}</span>
            </div>
            <ul className="mb-8 mt-6 flex-1 space-y-3">
              {plan.items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[15px] leading-6">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-orange-700 dark:text-orange-400" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <Link href={plan.href} className={publicPrimaryLinkClass}>{plan.action}</Link>
          </section>
        ))}
      </div>

      <div className="mt-12 grid gap-8 border-t pt-10 md:grid-cols-2 md:gap-14">
        <section>
          <h2 className={publicHeadingClass}>Storage and expiry</h2>
          <p className="mt-4 leading-7 text-muted-foreground">
            Files, note images, drawings, and pending uploads count toward the
            sender’s storage limit. Woff removes the files and notes when a room
            expires or its owner deletes it. Keep a copy of anything you need.
          </p>
        </section>
        <section>
          <h2 className={publicHeadingClass}>Monthly billing</h2>
          <p className="mt-4 leading-7 text-muted-foreground">
            If checkout is available, review the amount and tax before confirming.
            Manage renewal in your account. The billing terms cover cancellation,
            payment failure, and expiry. This pilot has no annual plan or lifetime storage.
          </p>
        </section>
      </div>
      <nav aria-label="Plan resources" className="mt-8 flex flex-wrap gap-x-6">
        <Link href="/help" className={publicLinkClass}>Sharing help</Link>
        <Link href="/terms#billing" className={publicLinkClass}>Billing terms</Link>
        <Link href="/contact" className={publicLinkClass}>Discuss the pilot</Link>
        {config.accountsEnabled && <Link href="/sign-in" className={publicLinkClass}>Sender sign-in</Link>}
      </nav>
    </PublicPageShell>
  );
}
