import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Logo } from "@/components/logo";

const groups = [
  {
    title: "Woff",
    links: [
      ["How it works", "/#how-it-works"],
      ["For freelancers", "/for-freelancers"],
      ["Pricing", "/pricing"],
      ["Blog", "/blog"],
    ],
  },
  {
    title: "Tools",
    links: [
      ["Online notepad", "/online-notepad"],
      ["Share notes without signing in", "/share-notes-online-without-login"],
      ["Notepad with a link", "/online-notepad-with-shareable-link"],
      ["Share text between devices", "/share-text-between-devices"],
      ["Share code snippets", "/share-code-snippets-online"],
    ],
  },
  {
    title: "Support",
    links: [
      ["Sharing help", "/help"],
      ["Recover a room", "/recover"],
      ["About Woff", "/about"],
      ["Contact us", "/contact"],
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t bg-muted/50 text-sm text-muted-foreground">
      <div className="mx-auto max-w-[1344px] px-5 sm:px-[6%] 2xl:px-12">
        <div className="grid grid-cols-2 gap-x-5 gap-y-9 py-12 sm:grid-cols-3 sm:py-16 lg:grid-cols-[1.6fr_1fr_1.4fr_1fr]">
          <div className="col-span-full lg:col-span-1">
            <Link href="/" aria-label="Woff home" className="inline-flex">
              <Logo width={98} height={28} className="w-24" />
            </Link>
            <p className="mt-4 max-w-[28ch] leading-6">
              Share files and notes with a link, a room code, or a QR code.
            </p>
          </div>
          {groups.map(({ title, links }) => (
            <div key={title} className={title === "Tools" ? "order-last col-span-2 sm:order-none sm:col-span-1" : ""}>
              <h3 className="mb-4 font-semibold text-foreground">{title}</h3>
              <ul className="space-y-3">
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="transition-colors hover:text-foreground hover:underline hover:underline-offset-4">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4 border-t py-6 text-[13px]">
          <span>© {new Date().getFullYear()} Woff Space</span>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <a href="#top" aria-label="Back to top" className="ml-auto inline-flex items-center gap-2 py-2 hover:text-foreground">
            <span className="hidden sm:inline">Back to top</span>
            <ArrowUp size={16} aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  );
}
