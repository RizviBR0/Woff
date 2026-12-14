import { ArticleSections, PublicPageShell, publicLinkClass } from "@/components/public-page-shell";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Read our terms of service. Understand the acceptable use guidelines, disclaimer of backups, and moderation policies at Woff Space.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <PublicPageShell
      title="Terms of Service"
      description="Last updated: October 4, 2026. Sharing, sender accounts, and the Pro pilot."
    >
      <ArticleSections sections={[
        {
          id: "acceptance",
          title: "1. Acceptance of Terms",
          body: (
            <>
              <p>Woff Proof orders are separate from sharing rooms. The first three trial orders per verified account are free. Pro includes 20 new orders each billing month. The first review link counts even if later deleted. Revisions for the same order and repeat exports are included until deletion or expiry, including after cancellation. Orders expire 30 days after initial submission. Save your own copies and verify the current version before printing. Anyone with a review link can respond. Reviewer names are self-reported, and previews may differ from production artwork.</p>
              <p>
                By accessing and using Woff Space (the &quot;Service&quot;), you agree to be bound by these terms. If you do not agree to all terms, please do not use the website or its facilities.
              </p>
            </>
          ),
        },
        {
          id: "acceptable-use",
          title: "2. Acceptable Use Guidelines",
          body: (
            <>
              <p>
                Basic sharing does not require signup. Every participant must act responsibly. You agree not to use our Service to:
              </p>
              <ul>
                <li>Upload, post, or share any content that is illegal, defamatory, harmful, or abusive.</li>
                <li>Share copyrighted files, images, or materials without proper authorization.</li>
                <li>Distribute malware, virus scripts, spyware, phishing links, or spam content.</li>
                <li>Disrupt, compromise, or overload our servers or database nodes.</li>
              </ul>
            </>
          ),
        },
        {
          id: "billing",
          title: "3. Sender Accounts and Paid Plans",
          body: (
            <>
              <p>Sender accounts are optional for basic sharing. Keep your sign-in email and recovery secrets under your control. A room recovery key restores room controls; it is not proof of ownership of a paid account or subscription.</p>
              <p>The pricing page states whether Pro checkout is open. The monthly pilot has explicit file, storage, room, and availability limits. Review the price, tax, billing interval, and checkout provider before confirming a purchase. Recipients do not need a paid plan to open an authorized delivery.</p>
              <p>When subscriptions are available, use Account to manage renewal and billing. Cancellation or a payment failure can change future plan access and room availability; review the effective date and room deadlines shown in your account. Download anything you need before those deadlines. Existing downloads cannot be recalled.</p>
              <p>For an incorrect charge, refund request, or billing problem, contact support with the purchase reference. Requests are reviewed with the checkout provider and the circumstances of the purchase. This page does not promise automatic refunds or remove rights that apply to your purchase.</p>
            </>
          ),
        },
        {
          id: "availability",
          title: "4. Availability and Support",
          body: (
            <>
              <p>Free rooms have a fixed 48-hour limit from creation for guests and signed-in Free users. Existing Free rooms receive a transition window of up to 48 hours. Pro owners can set or remove a deadline and choose a custom room code or URL. A room keeps the settings saved during an active Pro subscription after it ends. When a room expires or its owner deletes it, access ends immediately and Woff schedules its content for permanent deletion from its database and storage. Keep a separate copy of important files.</p>
              <p>Woff is operated from Bangladesh for an international audience. For sharing, account, abuse, or billing questions, use the contact page. Support and moderation response times vary; no response-time service level is included in the pilot.</p>
              <Link href="/contact" className={publicLinkClass}>Contact support</Link>
            </>
          ),
        },
        {
          id: "backups",
          title: "5. No Permanent Backups",
          body: (
            <>
              <p>
                Woff Space is for <strong>instant, temporary file sharing, not cloud storage</strong>. Keep your original files or download a copy of anything you need. It is not a permanent backup or vault storage service, including in Pro spaces.
              </p>
              <ul>
                <li>We make no guarantees of permanent data availability, uptime, or safety.</li>
                <li>Inactive, expired spaces are automatically pruned from our servers regularly.</li>
                <li>You are solely responsible for keeping copies or offline backups of your notes and documents.</li>
              </ul>
            </>
          ),
        },
        {
          id: "moderation",
          title: "6. Content Moderation and Removal",
          body: (
            <>
              <p>
                We reserve the right (but have no obligation) to remove any shared note, space, or file immediately if we receive a valid abuse report, copyright complaint, or detect activities violating security protocols. Suspicious or abusive IP ranges or device IDs may be blocked from creating spaces.
              </p>
            </>
          ),
        },
      ]} />
    </PublicPageShell>
  );
}
