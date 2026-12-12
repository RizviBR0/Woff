import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageShell, publicHeadingClass, publicLinkClass } from "@/components/public-page-shell";
import { EXTENSION_FILE_RETENTION, PRO_SPACE_RETENTION, STANDARD_SPACE_RETENTION } from "@/lib/sharing-copy";

export const metadata: Metadata = {
  title: "About",
  description: "Woff Space is for instant file sharing between devices and people. Learn how sharing works and why you should keep your own copies.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <PublicPageShell
      title="About Woff Space"
      description="Woff gives you a temporary room for the files you want to send and the notes that go with them."
      narrow
    >
      <div className="space-y-10 border-t pt-10 leading-7 text-muted-foreground [&_h2]:mb-3 [&_h2]:text-foreground">
        <section>
          <h2 className={publicHeadingClass}>One link for the whole handoff</h2>
          <p>
            Move a photo from your phone to your laptop, send a teammate a code
            snippet, or give a client a PDF with instructions. Put everything in
            a room and send the link. Neither of you needs an account for basic
            sharing. A sender account lets you manage rooms across devices.
          </p>
        </section>
        <section>
          <h2 className={publicHeadingClass}>Who can join</h2>
          <p>
            Woff keeps room and note pages out of search results. Anyone with an
            enabled room code or a valid invitation link can join, so send it
            only to the people you want in the room.
          </p>
        </section>
        <section>
          <h2 className={publicHeadingClass}>What happens to your files</h2>
          <p>{STANDARD_SPACE_RETENTION} {PRO_SPACE_RETENTION}</p>
          <p className="mt-4">
            {EXTENSION_FILE_RETENTION} When a room expires or its owner deletes it,
            Woff removes the contents from its database and storage. Keep your
            originals or download a copy before the room closes.
          </p>
        </section>
      </div>
      <nav aria-label="More about Woff" className="mt-10 flex flex-wrap gap-x-6 border-t pt-6">
        <Link href="/help" className={publicLinkClass}>Read the sharing guide</Link>
        <Link href="/privacy" className={publicLinkClass}>Privacy policy</Link>
        <Link href="/contact" className={publicLinkClass}>Contact the team</Link>
      </nav>
    </PublicPageShell>
  );
}
