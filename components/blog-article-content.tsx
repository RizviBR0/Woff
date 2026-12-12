import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { TemplateExample } from "@/components/template-example";
import { Button } from "@/components/ui/button";
import type { BlogPost } from "@/lib/blog";

type ArticleBlock =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "bullets"; items: string[] }
  | { type: "numbers"; items: string[] }
  | { type: "code"; language: string; code: string }
  | { type: "table"; rows: string[][] }
  | { type: "cta"; text: string };

function headingId(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function parseBlocks(content: string[]): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  for (let index = 0; index < content.length; index += 1) {
    const value = content[index].trim();
    if (!value) continue;
    if (value.startsWith("## ")) {
      blocks.push({ type: "heading", level: 2, text: value.slice(3) });
      continue;
    }
    if (value.startsWith("### ")) {
      blocks.push({ type: "heading", level: 3, text: value.slice(4) });
      continue;
    }
    if (value.startsWith("```")) {
      const lines = value.split("\n");
      blocks.push({
        type: "code",
        language: lines[0].slice(3).trim(),
        code: lines.slice(1, lines.at(-1)?.startsWith("```") ? -1 : undefined).join("\n"),
      });
      continue;
    }
    if (value.startsWith("|")) {
      const rows = value
        .split("\n")
        .map((line) =>
          line
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim()),
        )
        .filter(
          (row) =>
            row.length > 0 &&
            !row.every((cell) => /^:?-{3,}:?$/.test(cell)),
        );
      blocks.push({ type: "table", rows });
      continue;
    }
    if (value.startsWith("**CTA:**") || value.startsWith("CTA:")) {
      blocks.push({
        type: "cta",
        text: value.replace(/^\*\*CTA:\*\*\s*|^CTA:\s*/, ""),
      });
      continue;
    }
    if (/^[-*]\s+/.test(value)) {
      const items = [value.replace(/^[-*]\s+/, "")];
      while (index + 1 < content.length && /^[-*]\s+/.test(content[index + 1])) {
        index += 1;
        items.push(content[index].replace(/^[-*]\s+/, ""));
      }
      blocks.push({ type: "bullets", items });
      continue;
    }
    if (/^\d+\.\s+/.test(value)) {
      const items = [value.replace(/^\d+\.\s+/, "")];
      while (index + 1 < content.length && /^\d+\.\s+/.test(content[index + 1])) {
        index += 1;
        items.push(content[index].replace(/^\d+\.\s+/, ""));
      }
      blocks.push({ type: "numbers", items });
      continue;
    }
    blocks.push({ type: "paragraph", text: value });
  }
  return blocks;
}

function InlineText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${part}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${part}-${index}`}
          className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.88em] text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = link[2].trim();
      const linkClass =
        "font-medium text-foreground underline decoration-orange-500 underline-offset-4 hover:text-orange-700 dark:hover:text-orange-400";
      if (href.startsWith("/") && !href.startsWith("//")) {
        return (
          <Link key={`${part}-${index}`} href={href} className={linkClass}>
            {link[1]}
          </Link>
        );
      }
      if (/^(?:https?:\/\/|mailto:)/i.test(href)) {
        const isExternal = /^https?:\/\//i.test(href);
        return (
          <a
            key={`${part}-${index}`}
            href={href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className={linkClass}
          >
            {link[1]}
          </a>
        );
      }
      return link[1];
    }
    return part;
  });
}

export function BlogArticleContent({ post }: { post: BlogPost }) {
  const blocks = parseBlocks(post.content);

  return (
    <>
      {post.takeaways?.length ? (
        <aside className="mb-10 border-l-2 border-[#ff5a00] pl-5 sm:pl-6">
          <h2 className="text-lg font-semibold tracking-tight">At a glance</h2>
          <ul className="mt-3 list-disc space-y-2 pl-4">
            {post.takeaways.map((takeaway) => (
              <li key={takeaway} className="pl-1 leading-relaxed text-foreground/80">
                <InlineText text={takeaway} />
              </li>
            ))}
          </ul>
        </aside>
      ) : null}

      <div className="article-copy text-base leading-7 text-foreground/85 sm:text-[1.08rem] sm:leading-8">
        {blocks.map((block, index) => {
          if (block.type === "heading") {
            const Tag = block.level === 2 ? "h2" : "h3";
            return (
              <Tag
                key={`${block.text}-${index}`}
                id={headingId(block.text)}
                className={
                  block.level === 2
                    ? "scroll-mt-28 text-pretty text-2xl font-semibold tracking-[-0.035em] text-foreground sm:text-3xl"
                    : "scroll-mt-28 text-xl font-semibold tracking-tight text-foreground"
                }
              >
                {block.text}
              </Tag>
            );
          }
          if (block.type === "bullets" || block.type === "numbers") {
            const List = block.type === "bullets" ? "ul" : "ol";
            return (
              <List
                key={`${block.type}-${index}`}
                className={`ml-5 space-y-2 ${
                  block.type === "bullets" ? "list-disc" : "list-decimal"
                }`}
              >
                {block.items.map((item) => (
                  <li key={item} className="pl-1 marker:font-medium marker:text-foreground">
                    <InlineText text={item} />
                  </li>
                ))}
              </List>
            );
          }
          if (block.type === "code") {
            return (
              <TemplateExample
                key={`code-${index}`}
                title={["", "text", "txt"].includes(block.language) ? "Example" : block.language.toUpperCase()}
                text={block.code}
              />
            );
          }
          if (block.type === "table") {
            const [headings, ...rows] = block.rows;
            return (
              <div key={`table-${index}`} className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm text-foreground">
                  <thead className="border-b bg-muted">
                    <tr>
                      {headings?.map((cell) => (
                        <th key={cell} scope="col" className="px-4 py-3 font-semibold">{cell}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((row, rowIndex) => (
                      <tr key={`${row.join("-")}-${rowIndex}`} className="odd:bg-muted/35">
                        {row.map((cell, cellIndex) => (
                          <td key={`${cell}-${cellIndex}`} className="px-4 py-3 leading-6 text-foreground/75">
                            <InlineText text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          if (block.type === "cta") {
            return (
              <aside
                key={`cta-${index}`}
                className="flex flex-col items-start gap-5 border-t pt-8 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-lg font-medium leading-7 tracking-tight text-foreground">
                  <InlineText text={block.text} />
                </p>
                <Button asChild variant="primary" className="shrink-0">
                  <Link href={post.cta?.href || "/new"}>
                    {post.cta?.label || "Start sharing"}
                    <ArrowRight aria-hidden="true" size={17} />
                  </Link>
                </Button>
              </aside>
            );
          }
          return (
            <p key={`${block.text}-${index}`}>
              <InlineText text={block.text} />
            </p>
          );
        })}
      </div>

      {post.faq?.length ? (
        <section className="mt-14 border-t pt-10" aria-labelledby="faq-title">
          <h2 id="faq-title" className="text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
            Frequently asked questions
          </h2>
          <div className="mt-6 divide-y border-y">
            {post.faq.map((item) => (
              <details key={item.question} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                  <span>{item.question}</span>
                  <Plus size={19} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-45" />
                </summary>
                <p className="max-w-2xl pb-5 leading-7 text-muted-foreground">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
