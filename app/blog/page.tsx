import type { Metadata } from "next";
import { FieldNotes } from "./field-notes";
import { getPostHeadings, getPublishedBlogPosts, getReadingTime } from "@/lib/blog";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { SITE_URL, absoluteSocialImageUrl } from "@/lib/site-url";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Woff Field Notes: Faster Ways to Share Online",
  description:
    "Practical guides for sharing notes, text, images, files, and code with less setup. Learn lightweight workflows for quick online handoffs.",
  keywords: [
    "share notes online",
    "online notepad",
    "share text between devices",
    "share code snippets",
    "temporary file sharing",
  ],
  alternates: { canonical: "/blog" },
  openGraph: {
    title: "Woff Field Notes: Faster Ways to Share Online",
    description:
      "Clear, practical guides to moving notes, files, images, and code between people and devices.",
    type: "website",
    url: "/blog",
    siteName: "Woff Space",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Woff Space field notes" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Woff Field Notes: Faster Ways to Share Online",
    description: "Practical guides for faster, clearer online handoffs.",
    images: ["/og-image.png"],
  },
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function jsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export default function BlogPage() {
  const posts = getPublishedBlogPosts();
  const featured = posts.find((post) => post.featured) || posts[0];

  const blogSchema = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Woff Field Notes",
    description: metadata.description,
    url: `${SITE_URL}/blog`,
    publisher: { "@type": "Organization", name: "Woff Space", url: SITE_URL },
    blogPost: posts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      datePublished: post.date,
      dateModified: post.updatedDate || post.date,
      url: `${SITE_URL}/blog/${post.slug}`,
      image: absoluteSocialImageUrl(post.coverImageUrl),
      author: { "@type": "Organization", name: post.author.name },
    })),
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-20 lg:pb-24">
        <FieldNotes
          posts={posts.map((post) => ({
            slug: post.slug,
            title: post.title,
            excerpt: post.excerpt,
            date: post.date,
            dateLabel: formatDate(post.date),
            tags: post.tags,
            readingTime: getReadingTime(post),
          }))}
          featuredSlug={featured?.slug}
          sections={featured ? getPostHeadings(featured) : []}
        />
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(blogSchema) }} />
    </div>
  );
}
