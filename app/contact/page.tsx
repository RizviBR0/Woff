import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Calendar, Mail } from "lucide-react";
import { PublicPageShell, publicHeadingClass, publicLinkClass } from "@/components/public-page-shell";

export const metadata: Metadata = {
  title: "Contact and Support",
  description: "Send feedback, get help with Woff, submit an abuse report, or book a meeting with the team.",
  alternates: { canonical: "/contact" },
};

const email = "sabbirh9990@gmail.com";

export default function ContactPage() {
  return (
    <PublicPageShell
      title="Contact the Woff team"
      description="Get help with sharing, accounts, billing, or your next project handoff."
    >
      <div className="divide-y border-y">
        <a href={`mailto:${email}`} className="group grid items-center gap-x-5 gap-y-2 py-7 md:grid-cols-[auto_1fr_auto] md:py-9">
          <Mail className="hidden h-6 w-6 md:block" aria-hidden="true" />
          <div>
            <h2 className={publicHeadingClass}>Email us</h2>
            <p className="mt-1 leading-7 text-muted-foreground">
              Ask for technical support, suggest a feature, or discuss a partnership.
            </p>
          </div>
          <span className="flex items-center gap-2 text-[15px] font-medium group-hover:underline group-hover:underline-offset-4">
            {email}
            <ArrowUpRight className="h-4 w-4 text-orange-700 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 dark:text-orange-400" aria-hidden="true" />
          </span>
        </a>
        <a href="https://calendly.com/rizvibr0/30min" target="_blank" rel="noopener noreferrer" className="group grid items-center gap-x-5 gap-y-2 py-7 md:grid-cols-[auto_1fr_auto] md:py-9">
          <Calendar className="hidden h-6 w-6 md:block" aria-hidden="true" />
          <div>
            <h2 className={publicHeadingClass}>Schedule a call</h2>
            <p className="mt-1 leading-7 text-muted-foreground">
              Talk to the founders on a 30-minute voice or video call.
            </p>
          </div>
          <span className="flex items-center gap-2 text-[15px] font-medium group-hover:underline group-hover:underline-offset-4">
            Book on Calendly
            <ArrowUpRight className="h-4 w-4 text-orange-700 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 dark:text-orange-400" aria-hidden="true" />
          </span>
        </a>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <section>
          <h2 className="text-lg font-semibold tracking-tight">What to include in a support request</h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            For an upload or account issue, include the action, error message,
            browser, and approximate time. For billing or refunds, include your
            purchase reference and the account email used at checkout. Do not send
            passwords, recovery keys, card details, or private file contents.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold tracking-tight">Report abuse or a copyright issue</h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            To report malicious, fraudulent, or unauthorized copyrighted content, email{" "}
            <a href={`mailto:${email}`} className="break-words text-foreground underline underline-offset-4">{email}</a>{" "}
            with the relevant reference and your concern. We review reports and may
            restrict or remove content. Review times vary, so we can’t guarantee
            an immediate response.
          </p>
        </section>
      </div>
      <nav aria-label="More support" className="mt-8 flex flex-wrap gap-x-6">
        <Link href="/help" className={publicLinkClass}>Sharing help</Link>
        <Link href="/account" className={publicLinkClass}>Account and billing</Link>
        <Link href="/terms#billing" className={publicLinkClass}>Billing terms</Link>
      </nav>
    </PublicPageShell>
  );
}
