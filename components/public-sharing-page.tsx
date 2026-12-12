import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GuideSteps, PublicPageShell, publicHeadingClass, publicLinkClass, publicPrimaryLinkClass } from "@/components/public-page-shell";
import { TemplateExample } from "@/components/template-example";

export interface PublicSharingWorkflow {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  action: string;
  steps: Array<{ title: string; text: string }>;
  exampleTitle: string;
  example: string;
  useCases: string[];
  boundary: string;
}

export function PublicSharingPage({ workflow }: { workflow: PublicSharingWorkflow }) {
  return (
    <PublicPageShell
      title={`${workflow.title} ${workflow.accent}`}
      description={workflow.description}
      actions={
        <>
          <Link href="/new" className={publicPrimaryLinkClass}>
            {workflow.action} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
          <Link href="/help" className={publicLinkClass}>Sharing help</Link>
        </>
      }
    >
      <GuideSteps steps={workflow.steps} />
      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
        <TemplateExample title={workflow.exampleTitle} text={workflow.example} />
        <div className="space-y-8">
          <section>
            <h2 className={publicHeadingClass}>When to use it</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-7 text-muted-foreground">
              {workflow.useCases.map((useCase) => <li key={useCase}>{useCase}</li>)}
            </ul>
          </section>
          <section>
            <h2 className={publicHeadingClass}>Before you share</h2>
            <p className="mt-4 text-[15px] leading-7 text-muted-foreground">{workflow.boundary}</p>
            <p className="mt-4 text-[15px] leading-7 text-muted-foreground">
              Free rooms expire 48 hours after creation. Pro owners can choose a different
              deadline in Share. Check the room’s top bar before sharing.
            </p>
          </section>
        </div>
      </div>
      <nav aria-label="Related tools" className="mt-12 flex flex-wrap gap-x-6 border-t pt-6">
        <Link href="/online-notepad" className={publicLinkClass}>Online notepad</Link>
        <Link href="/for-freelancers" className={publicLinkClass}>Project handoffs</Link>
        <Link href="/pricing" className={publicLinkClass}>Plans and limits</Link>
      </nav>
    </PublicPageShell>
  );
}
