import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ArrowUp, ChevronDown } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { BlogArticleContent } from "@/components/blog-article-content";
import {
  getPostBySlug,
  getPostHeadings,
  getPublishedBlogPosts,
  getReadingTime,
  getRelatedPosts,
} from "@/lib/blog";
import { SITE_URL, absoluteSocialImageUrl } from "@/lib/site-url";

export const revalidate = 3600;

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function jsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function generateStaticParams() {
  return getPublishedBlogPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post || post.date > new Date().toISOString().slice(0, 10)) {
    return { title: "Article not found", robots: { index: false } };
  }

  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.excerpt;
  const image = absoluteSocialImageUrl(post.coverImageUrl);

  return {
    title,
    description,
    keywords: post.tags,
    authors: [{ name: post.author.name }],
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title,
      description,
      type: "article",
      url: `/blog/${post.slug}`,
      siteName: "Woff Space",
      publishedTime: post.date,
      modifiedTime: post.updatedDate || post.date,
      authors: [post.author.name],
      tags: post.tags,
      images: [{ url: image, width: 1200, height: 630, alt: post.coverAlt || post.title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post || post.date > new Date().toISOString().slice(0, 10)) notFound();

  const headings = getPostHeadings(post);
  const relatedPosts = getRelatedPosts(post);
  const readingTime = getReadingTime(post);
  const articleUrl = `${SITE_URL}/blog/${post.slug}`;
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.seoDescription || post.excerpt,
    url: articleUrl,
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    image: absoluteSocialImageUrl(post.coverImageUrl),
    datePublished: post.date,
    dateModified: post.updatedDate || post.date,
    author: { "@type": "Organization", name: post.author.name, url: SITE_URL },
    publisher: {
      "@type": "Organization",
      name: "Woff Space",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/android-chrome-512x512.png` },
    },
    keywords: post.tags.join(", "),
    wordCount: post.content.join(" ").split(/\s+/).length,
    timeRequired: `PT${readingTime}M`,
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: articleUrl },
    ],
  };
  const faqSchema = post.faq?.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: post.faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      }
    : null;

  const outline = (
    <nav aria-label="Article sections">
      <ol className="divide-y">
        {headings.map(({ id, title }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="block py-3 text-sm leading-5 text-muted-foreground transition-colors hover:text-orange-700 dark:hover:text-orange-400"
            >
              {title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-10 sm:px-8 sm:py-14">
        <article>
          <header className="border-b border-foreground/30 pb-8 sm:pb-10">
            <Link
              href="/blog"
              className="group inline-flex items-center gap-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
              All field notes
            </Link>
            <h1 className="mt-6 max-w-4xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.05em] sm:mt-9 sm:text-5xl lg:text-6xl">
              {post.title}
            </h1>
            <p className="mt-5 max-w-3xl text-pretty text-lg leading-relaxed text-muted-foreground sm:text-xl">
              {post.excerpt}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-muted-foreground">
              <span className="flex items-center gap-2 font-medium text-foreground">
                {post.author.avatarUrl && (
                  <Image
                    src={post.author.avatarUrl}
                    alt=""
                    width={28}
                    height={28}
                    className="rounded-full"
                  />
                )}
                {post.author.name}
              </span>
              <span>{readingTime} min read</span>
              <span>Published <time dateTime={post.date}>{formatDate(post.date)}</time></span>
              {post.updatedDate && post.updatedDate !== post.date && (
                <span>Updated <time dateTime={post.updatedDate}>{formatDate(post.updatedDate)}</time></span>
              )}
            </div>
          </header>

          <div className="grid gap-8 pb-14 pt-5 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-16 lg:pt-12 xl:gap-24">
            {headings.length > 0 && (
              <aside className="lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100svh-9rem)] lg:overflow-y-auto">
                <details className="group border-b lg:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-3 font-semibold [&::-webkit-details-marker]:hidden">
                    In this article
                    <ChevronDown aria-hidden="true" className="h-5 w-5 transition-transform group-open:rotate-180" />
                  </summary>
                  {outline}
                </details>
                <div className="hidden lg:block">
                  <h2 className="mb-2 text-sm font-semibold">In this article</h2>
                  {outline}
                  <a href="#main-content" className="mt-3 inline-flex items-center gap-2 py-2 text-sm font-medium hover:underline">
                    Back to top
                    <ArrowUp aria-hidden="true" className="h-4 w-4 text-[#ff5a00]" />
                  </a>
                </div>
              </aside>
            )}
            <div className="mx-auto w-full min-w-0 max-w-[45rem] [overflow-wrap:anywhere] lg:col-start-1 lg:row-start-1">
              <BlogArticleContent post={post} />
              <p className="mt-10 text-sm text-muted-foreground">
                Topics &nbsp; <span className="text-foreground">{post.tags.join(" · ")}</span>
              </p>
            </div>
          </div>
        </article>

        {relatedPosts.length > 0 && (
          <section className="border-t border-foreground/30 py-10" aria-labelledby="related-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <h2 id="related-heading" className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
                Related articles
              </h2>
              <Link href="/blog" className="text-sm font-medium underline-offset-4 hover:underline">All field notes</Link>
            </div>
            <div className="mt-6 divide-y">
              {relatedPosts.map((related) => (
                <Link
                  key={related.slug}
                  href={`/blog/${related.slug}`}
                  className="group grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 py-6 sm:grid-cols-[10rem_1fr_auto]"
                >
                  <time dateTime={related.date} className="col-span-full text-sm text-muted-foreground sm:col-span-1">
                    {formatDate(related.date)}
                  </time>
                  <h3 className="text-lg font-medium leading-snug tracking-tight sm:text-xl">{related.title}</h3>
                  <span className="flex items-center gap-5 text-sm text-muted-foreground">
                    <span className="hidden md:block">{getReadingTime(related)} min read</span>
                    <ArrowRight aria-hidden="true" className="h-5 w-5 transition group-hover:translate-x-1 group-hover:text-[#ff5a00]" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbSchema) }} />
      {faqSchema ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqSchema) }} />
      ) : null}
    </div>
  );
}
