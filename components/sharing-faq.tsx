import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SHARING_FAQS } from "@/lib/sharing-copy";
import { PublicDisclosure } from "./public-page-shell";
import styles from "./homepage.module.css";

export function SharingFaq() {
  return (
    <section id="sharing-faq" aria-labelledby="sharing-faq-title" className={styles.faq}>
      <div>
        <h2 id="sharing-faq-title" className={styles.title}>
          Sharing FAQ<span>.</span>
        </h2>
        <Link href="/help" className="mt-4 inline-flex items-center gap-2 py-2 text-sm font-semibold hover:underline hover:underline-offset-4">
          Visit the help center <ArrowRight aria-hidden size={16} />
        </Link>
      </div>
      <div className={styles.questions}>
        {SHARING_FAQS.map(({ question, answer }) => (
          <PublicDisclosure key={question} title={question}>
            <p>{answer}</p>
          </PublicDisclosure>
        ))}
      </div>
      <section id="contact" className={styles.contact} aria-labelledby="contact-title">
        <h3 id="contact-title" className={styles.handwriting}>Still have questions?</h3>
        <div className="flex flex-wrap gap-x-5 text-sm">
          <Link href="/contact" className="inline-flex items-center gap-1 py-2 font-medium hover:underline hover:underline-offset-4">
            Contact support <ArrowUpRight size={15} aria-hidden />
          </Link>
          <a
            href="https://calendly.com/rizvibr0/30min"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 py-2 hover:underline hover:underline-offset-4"
          >
            Schedule a call <ArrowUpRight size={15} aria-hidden />
          </a>
        </div>
      </section>
    </section>
  );
}
