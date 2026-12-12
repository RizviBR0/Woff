import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GuideSteps, PublicPageShell, publicHeadingClass, publicLinkClass, publicPrimaryLinkClass } from "@/components/public-page-shell";
import { TemplateExample } from "@/components/template-example";

export const metadata: Metadata = {
  title: "Project Handoffs for Freelancers",
  description: "Deliver project files and instructions in one Woff room. Start with a reusable website handoff note; your client does not need an account.",
  alternates: { canonical: "/for-freelancers" },
};

const example = "# Project handoff\n\n## Project\nClient: Example Studio\nDelivery: Homepage draft\n\n## Included files\n- Homepage screenshot\n- Copy draft\n- Setup instructions\n\n## What to review\nConfirm the headline and contact button.\n\n## Next action\nReply in the room with corrections by Friday.\n\n## Keep a copy\nDownload the files and export this note before the room deadline.\n\n## Scope\nCredentials and permanent project records stay in their own secure systems.";

const steps = [
  {
    title: "Write a handoff note",
    text: "List the files you’re delivering and the decision you need from your client.",
  },
  {
    title: "Attach the files",
    text: "Add screenshots, PDFs or code. Mark up an image to point out a detail for review.",
  },
  {
    title: "Send the room link",
    text: "Tell your client when to download the files. Keep the originals in your project archive.",
  },
];

export default function FreelancerPage() {
  return (
    <PublicPageShell
      title="Hand off a project in one link"
      description="Send your client the files and instructions together. They can open the room and reply without signing up."
      actions={
        <>
          <Link href="/new?template=project-handoff" className={publicPrimaryLinkClass}>
            Start a project handoff <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
          <Link href="/pricing" className={publicLinkClass}>Explore the Pro pilot</Link>
        </>
      }
    >
      <GuideSteps steps={steps} />
      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
        <TemplateExample title="Project handoff note" text={example} />
        <section className="space-y-5">
          <h2 className={publicHeadingClass}>What your client can do</h2>
          <p className="leading-7 text-muted-foreground">
            In a free room, your client can read the brief, download files, and send
            comments or marked-up images. Only the author can edit a note.
            Keep formal approvals and permanent records in your own system.
          </p>
          <p className="leading-7 text-muted-foreground">
            The Pro pilot adds custom room names, deadlines, and read-only delivery.
            Check pricing for availability. Woff doesn’t offer upload-only requests,
            team workspaces, or large video delivery.
          </p>
          <nav aria-label="More about handoffs" className="flex flex-col items-start border-t pt-4">
            <Link href="/help" className={publicLinkClass}>Sharing help and upload limits</Link>
            <Link href="/blog/website-project-handoff-checklist" className={publicLinkClass}>Website handoff checklist</Link>
            <Link href="/contact" className={publicLinkClass}>Tell us about your last handoff</Link>
          </nav>
        </section>
      </div>
    </PublicPageShell>
  );
}
