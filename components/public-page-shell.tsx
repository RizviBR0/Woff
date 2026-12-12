import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PublicPageShell({
  title,
  description,
  actions,
  narrow,
  children,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  narrow?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main
        id="main-content"
        className={cn(
          "mx-auto w-full flex-1 px-5 py-12 sm:px-8 sm:py-20 lg:pb-24",
          narrow ? "max-w-3xl" : "max-w-6xl",
        )}
      >
        <header className="mb-10 sm:mb-14">
          <h1 className="max-w-[22ch] text-balance text-[clamp(2.25rem,5.4vw,4.25rem)] font-semibold leading-[1.06] tracking-[-0.055em]">
            {title}<span aria-hidden="true" className="text-[#ff5a00]">.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            {description}
          </p>
          {actions && <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">{actions}</div>}
        </header>
        {children}
      </main>
      <Footer />
    </div>
  );
}

export const publicCardClass = "rounded-2xl border bg-card p-5 sm:p-8";
export const publicPrimaryLinkClass = cn(buttonVariants({
  variant: "primary",
  size: "primary",
  className: "h-auto min-h-12 whitespace-normal px-5 text-center",
}));
export const publicLinkClass =
  "inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium text-foreground underline decoration-foreground/30 underline-offset-[5px] transition-colors hover:decoration-[#ff5a00] focus-visible:outline-offset-4";
export const publicHeadingClass = "text-xl font-semibold tracking-tight sm:text-2xl";

export function PublicDisclosure({
  id,
  title,
  open,
  children,
}: {
  id?: string;
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details id={id} open={open} className="group scroll-mt-28">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-medium tracking-tight focus-visible:outline-offset-4 sm:text-lg [&::-webkit-details-marker]:hidden">
        {title}
        <Plus className="h-5 w-5 shrink-0 transition-transform group-open:rotate-45 group-hover:text-orange-700 dark:group-hover:text-orange-400" aria-hidden="true" />
      </summary>
      <div className="max-w-[68ch] space-y-4 pb-7 leading-7 text-muted-foreground">
        {children}
      </div>
    </details>
  );
}

export function GuideSteps({ steps }: { steps: { title: string; text: string }[] }) {
  return (
    <ol aria-label="Sharing steps" className="mb-12 grid gap-8 border-t pt-8 md:grid-cols-3 lg:gap-14">
      {steps.map((step, index) => (
        <li key={step.title}>
          <span aria-hidden="true" className="font-mono text-sm text-orange-700 dark:text-orange-400">
            {String(index + 1).padStart(2, "0")}
          </span>
          <h2 className="mb-2 mt-3 text-lg font-semibold tracking-tight">{step.title}</h2>
          <p className="text-[15px] leading-7 text-muted-foreground">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}

export function ArticleSections({
  sections,
}: {
  sections: { id: string; title: string; body: ReactNode }[];
}) {
  return (
    <div className="grid gap-8 border-t pt-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-20 lg:pt-12">
      <nav aria-label="On this page" className="self-start lg:sticky lg:top-28">
        <h2 className="mb-3 text-sm font-semibold">On this page</h2>
        <ol className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-1">
          {sections.map(({ id, title }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="block py-2 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="max-w-[70ch] space-y-10">
        {sections.map(({ id, title, body }) => (
          <section key={id} aria-labelledby={id}>
            <h2 id={id} className={`${publicHeadingClass} scroll-mt-28 target:underline target:decoration-[#ff5a00] target:underline-offset-8`}>
              {title}
            </h2>
            <div className="mt-4 space-y-4 leading-7 text-muted-foreground [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-3 [&_ul]:pl-5">
              {body}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
