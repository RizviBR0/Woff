import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { TransferExample } from "@/components/transfer-example";
import { SharingFaq } from "@/components/sharing-faq";

export function HomepageSections() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-16 py-16 sm:scroll-mt-20 sm:py-24">
        <h2 id="how-title" className="mb-9 text-4xl font-semibold tracking-[-0.055em] sm:mb-12 sm:text-5xl">
          How it works<span className="text-[#ff5a00]">.</span>
        </h2>
        <TransferExample />
      </section>

      <SharingFaq />

      <section id="contact" className="flex scroll-mt-20 flex-col justify-between gap-5 border-t py-12 sm:flex-row sm:items-center sm:py-16">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Still have questions?</h2>
        <div className="flex flex-wrap gap-x-7 gap-y-2">
          <Link href="/contact" className="inline-flex items-center gap-2 py-2 text-sm font-semibold hover:underline hover:underline-offset-4">
            Contact support <ArrowUpRight size={16} aria-hidden />
          </Link>
          <a
            href="https://calendly.com/rizvibr0/30min"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 py-2 text-sm text-muted-foreground hover:text-foreground hover:underline hover:underline-offset-4"
          >
            Schedule a call <ArrowUpRight size={16} aria-hidden />
          </a>
        </div>
      </section>
    </div>
  );
}
