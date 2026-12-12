import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SHARING_FAQS } from "@/lib/sharing-copy";
import { PublicDisclosure } from "./public-page-shell";

export function SharingFaq() {
  return (
    <section id="sharing-faq" aria-labelledby="sharing-faq-title" className="grid scroll-mt-20 gap-8 border-t py-16 sm:py-24 lg:grid-cols-[2fr_3fr]">
      <div>
        <h2 id="sharing-faq-title" className="text-4xl font-semibold tracking-[-0.055em] sm:text-5xl">
          Sharing FAQ<span className="text-[#ff5a00]">.</span>
        </h2>
        <Link href="/help" className="mt-4 inline-flex items-center gap-2 py-2 text-sm font-semibold hover:underline hover:underline-offset-4">
          Visit the help center <ArrowRight aria-hidden size={16} />
        </Link>
      </div>
      <div className="divide-y border-y">
        {SHARING_FAQS.map(({ question, answer }) => (
          <PublicDisclosure key={question} title={question}>
            <p>{answer}</p>
          </PublicDisclosure>
        ))}
      </div>
    </section>
  );
}
