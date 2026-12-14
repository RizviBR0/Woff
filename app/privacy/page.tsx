import { ArticleSections, PublicPageShell, publicLinkClass } from "@/components/public-page-shell";
import type { Metadata } from "next";
import Link from "next/link";
import { EXTENSION_FILE_RETENTION, PRO_SPACE_RETENTION, STANDARD_SPACE_RETENTION } from "@/lib/sharing-copy";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Woff handles temporary shared content, anonymous sessions, optional sender accounts, public-page measurement, and checkout data.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPage() {
  return (
    <PublicPageShell
      title="Privacy Policy"
      description="Last updated: October 4, 2026. How we handle shares and sender accounts."
    >
      <ArticleSections sections={[
        {
          id: "proof",
          title: "Order approvals",
          body: <p>Checking a roster runs in your browser. Choosing to keep a draft for sign-in or checkout stores it in that tab. When you create a review link we store the design preview, roster, previous roster on revision, order details and any reviewer name, response and time. Anyone with the review link can see the order and respond while pending. Share privately and only submit information you are permitted to share. A separate print status link shows the order ID, version and status. Orders become unavailable after 30 days or earlier deletion. We schedule expired records for removal and keep account usage counts for plan limits.</p>,
        },
        {
          id: "sharing",
          title: "1. Sharing and Optional Accounts",
          body: (
            <>
              <p>
                Basic sharing and receiving do not require an email address or traditional account. Woff creates an anonymous session identifier to enforce room membership and ownership. If you choose a sender account, we use your email address for sign-in and account support. Files, notes, and any personal details you choose to put in them are stored to provide the sharing service.
              </p>
            </>
          ),
        },
        {
          id: "retention",
          title: "2. Data Storage and Retention",
          body: (
            <>
              <p>
                We hold your files, notes, and text to make sharing possible. Woff is for instant sharing, not permanent cloud storage or backups. Keep your own copy of anything you need.
              </p>
              <ul>
                <li>
                  <strong>Room availability</strong> — {STANDARD_SPACE_RETENTION} Expiry ends access. Woff then permanently removes the room’s files and notes from its database and storage.
                </li>
                <li><strong>Extension Uploads:</strong> {EXTENSION_FILE_RETENTION}</li>
                <li><strong>Pro Spaces:</strong> {PRO_SPACE_RETENTION}</li>
                <li>
                  <strong>Manual deletion</strong> — Senders can delete their own messages. A room owner can delete the entire room and its files. Access ends immediately, and Woff queues the files for permanent removal.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "cookies",
          title: "3. Cookies and Browser Data",
          body: (
            <>
              <p>
                Functional browser data supports sign-in, ownership, preferences, and draft recovery. Public-page measurement, if enabled, is described separately below.
              </p>
              <ul>
                <li>
                  <strong>Session cookies:</strong> Supabase Authentication provides anonymous or signed-in sessions used to authorize access. Optional email sign-in links are separate from room invitation and recovery secrets.
                </li>
                <li>
                  <strong>Local storage:</strong> Used for interface preferences, unsaved note recovery drafts, the last used room, and locally saved room recovery keys. Clearing browser data can remove these local copies.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "analytics",
          title: "4. Analytics Services",
          body: (
            <>
              <p>
                Third-party analytics scripts are disabled. Private first-party daily counters measure room and note creation, file publication, authorized share or download initiation, and upload failure. These counters contain no note contents, filenames, titles, invitation links, room codes, recovery keys or user identifiers. Service operations can retain session identifiers, timestamps, usage records and security or error records needed for access control, quotas, billing and support. A download initiation counter does not prove that a download completed.
              </p>
            </>
          ),
        },
        {
          id: "providers",
          title: "5. Service and Checkout Providers",
          body: (
            <>
              <p>Woff uses hosting, authentication, database, and file-storage providers to operate the service. Shared content is processed by these systems so recipients can view it; Woff does not provide end-to-end encryption. A private note restricts access to its creator, while shared room content is available to authorized participants.</p>
              <p>If checkout is available, the provider identified at checkout handles payment details and may collect billing and tax information. Woff keeps purchase or subscription references and status to manage your plan. Full card numbers are handled by the checkout provider, not stored by Woff.</p>
            </>
          ),
        },
        {
          id: "deletion",
          title: "6. Access, Deletion, and Questions",
          body: (
            <>
              <p>Use room controls to remove owned content. For account-data or deletion requests, contact us from the account email so ownership can be verified. Deleting a room does not withdraw copies recipients already downloaded. Billing records needed to handle transactions, disputes, or required record keeping may remain after content is removed.</p>
              <Link href="/contact" className={publicLinkClass}>Contact us about your data</Link>
            </>
          ),
        },
      ]} />
    </PublicPageShell>
  );
}
