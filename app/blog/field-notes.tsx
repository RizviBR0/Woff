"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicSearch } from "@/components/public-search";
import type { BlogPost } from "@/lib/blog";

type PostSummary = Pick<BlogPost, "title" | "slug" | "date" | "excerpt" | "tags"> & {
  dateLabel: string;
  readingTime: number;
};

interface FieldNotesProps {
  posts: PostSummary[];
  featuredSlug?: string;
  sections: { id: string; title: string }[];
}

export function FieldNotes({ posts, featuredSlug, sections }: FieldNotesProps) {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const featured = terms.length ? undefined : posts.find((post) => post.slug === featuredSlug);
  const results = posts.filter((post) => {
    if (post === featured) return false;
    const text = [post.title, post.excerpt, ...post.tags].join(" ").toLowerCase();
    return terms.every((word) => text.includes(word));
  });

  function clearSearch() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <>
      <header className="flex flex-col gap-6 border-b border-foreground/30 pb-8 md:flex-row md:items-end md:justify-between lg:pb-10">
        <div>
          <h1 className="text-[clamp(2.25rem,5.4vw,4.25rem)] font-semibold leading-[1.06] tracking-[-0.055em]">
            Field notes<span className="text-[#ff5a00]">.</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Guides to sharing files, notes and code with Woff.
          </p>
        </div>
        <PublicSearch
          query={query}
          onChange={setQuery}
          inputRef={search}
          label="Search articles"
          controls="field-notes"
          className="md:w-72"
        />
      </header>

      <div id="field-notes">
        {featured && (
          <article className="grid gap-8 border-b border-foreground/30 py-10 md:grid-cols-[1.4fr_1fr] md:items-center lg:gap-24 lg:py-14">
            <Link href={`/blog/${featured.slug}`} className="group block">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span className="font-medium text-orange-700 dark:text-orange-400">Featured</span>
                <time dateTime={featured.date}>{featured.dateLabel}</time>
                <span>{featured.readingTime} min read</span>
              </div>
              <h2 className="mt-4 text-balance text-3xl font-semibold leading-[1.1] tracking-[-0.045em] sm:text-4xl lg:text-[2.75rem]">
                {featured.title}
              </h2>
              <p className="mt-4 max-w-xl leading-7 text-muted-foreground">{featured.excerpt}</p>
              <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold">
                Read article
                <ArrowRight aria-hidden="true" className="h-4 w-4 text-[#ff5a00] transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
            {sections.length > 0 && (
              <nav aria-label="Featured article sections" className="md:border-l md:pl-7 lg:pl-10">
                <h3 className="mb-1 text-sm font-semibold">Jump to a section</h3>
                <ol className="divide-y">
                  {sections.map((section, index) => (
                    <li key={section.id}>
                      <Link
                        href={`/blog/${featured.slug}#${section.id}`}
                        className="flex gap-4 py-3 text-sm leading-5 transition-colors hover:text-orange-700 dark:hover:text-orange-400"
                      >
                        <span aria-hidden="true" className="font-mono text-muted-foreground">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        {section.title}
                      </Link>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
          </article>
        )}

        <p role="status" className={terms.length ? "border-b py-5 text-sm text-muted-foreground" : "sr-only"}>
          {terms.length > 0 && (results.length === 1 ? "1 article found" : `${results.length} articles found`)}
        </p>
        {!results.length && terms.length > 0 && (
          <div className="py-14 text-center">
            <p className="text-xl font-medium tracking-tight">Try a different title or topic.</p>
            <button type="button" className="mt-4 p-2 text-sm underline underline-offset-4" onClick={clearSearch}>
              Show all articles
            </button>
          </div>
        )}
        <div className="divide-y">
          {results.map((post) => (
            <article key={post.slug}>
              <Link
                href={`/blog/${post.slug}`}
                className="group grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 py-7 sm:grid-cols-[8rem_1fr_auto] sm:py-9 lg:grid-cols-[11rem_1fr_auto] lg:gap-x-10"
              >
                <div className="col-span-full flex gap-4 text-sm leading-6 text-muted-foreground sm:col-span-1 sm:flex-col sm:gap-1">
                  <time dateTime={post.date}>{post.dateLabel}</time>
                  <span>{post.readingTime} min read</span>
                </div>
                <div>
                  <h2 className="text-pretty text-xl font-semibold leading-tight tracking-[-0.03em] sm:text-2xl">
                    {post.title}
                  </h2>
                  <p className="mt-2 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {post.excerpt}
                  </p>
                </div>
                <ArrowRight aria-hidden="true" className="mt-1 h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-[#ff5a00]" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
