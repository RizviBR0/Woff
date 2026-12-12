"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Loader2 } from "lucide-react";
import { useCreateSpace } from "@/lib/hooks/use-create-space";
import { STANDARD_SPACE_RETENTION, PRO_SPACE_RETENTION } from "@/lib/sharing-copy";
import { GuideSteps, PublicDisclosure, PublicPageShell, publicHeadingClass } from "@/components/public-page-shell";
import { Button } from "@/components/ui/button";

const steps = [
  {
    title: "Open a room",
    text: "Create a free room in this browser and choose Note in the message bar.",
  },
  {
    title: "Write your note",
    text: "Add headings, links, code, or a checklist. Wait for the editor to confirm your changes are saved.",
  },
  {
    title: "Send a link",
    text: "Use Share in the note for a direct link. Share the whole room if your reader needs the files and conversation too.",
  },
];

const faqs = [
  {
    question: "Do I need an account?",
    answer: "You can write and receive notes without signing up. A sender account lets you manage rooms you own across devices.",
  },
  {
    question: "Is the online notepad free?",
    answer: "Basic sharing is free within the file and storage limits. The Pro pilot adds options for senders. Readers never need a subscription.",
  },
  {
    question: "Can someone else edit my note?",
    answer: "Only the author can edit a note. In a shared room, other people can send their own messages and notes. Room messages update while you’re connected.",
  },
  {
    question: "Can I share files and images too?",
    answer: "Yes. Add images, PDFs, other files, or drawings to the same room as your notes.",
  },
  {
    question: "How long can I access my notes?",
    answer: `${STANDARD_SPACE_RETENTION} ${PRO_SPACE_RETENTION} Expired rooms become unavailable and are scheduled for deletion. Export notes you need before the room closes.`,
  },
];

const guides = [
  { href: "/share-notes-online-without-login", label: "Share meeting notes without signing in" },
  { href: "/online-notepad-with-shareable-link", label: "Create a shareable link for a note" },
  { href: "/share-text-between-devices", label: "Move text from a phone to a laptop" },
  { href: "/share-code-snippets-online", label: "Share a code snippet" },
];

export function OnlineNotepadClient() {
  const { isCreating, createAndNavigate } = useCreateSpace();

  return (
    <PublicPageShell
      title="Online notepad with a shareable link"
      description="Send meeting notes, a study guide, or a code sample with its supporting files. No sign-up required. Export a copy before your room expires."
      actions={
        <Button variant="primary" onClick={() => void createAndNavigate()} disabled={isCreating}>
          {isCreating ? (
            <>Creating room… <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /></>
          ) : (
            <>Create a free notepad <ArrowRight className="h-4 w-4" aria-hidden="true" /></>
          )}
        </Button>
      }
    >
      <GuideSteps steps={steps} />
      <div className="grid gap-12 border-t pt-10 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
        <section>
          <h2 className={publicHeadingClass}>Common questions</h2>
          <div className="mt-5 divide-y border-y">
            {faqs.map(({ question, answer }) => (
              <PublicDisclosure key={question} title={question}>
                <p>{answer}</p>
              </PublicDisclosure>
            ))}
          </div>
        </section>
        <nav aria-label="Notepad guides">
          <h2 className={publicHeadingClass}>Notepad guides</h2>
          <ul className="mt-5 divide-y border-y">
            {guides.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className="group flex items-center justify-between gap-4 py-5 text-[15px] leading-6 hover:underline hover:underline-offset-4">
                  {label}
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-orange-700 dark:group-hover:text-orange-400" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </PublicPageShell>
  );
}
