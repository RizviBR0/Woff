import { MetadataRoute } from "next";
import { getPublishedBlogPosts } from "@/lib/blog";
import { SITE_URL } from "@/lib/site-url";

export const revalidate = 3600;

const staticRoutes = [
  {
    path: "",
    changeFrequency: "weekly",
    priority: 1,
  },
  {
    path: "/blog",
    changeFrequency: "weekly",
    priority: 0.8,
  },
  {
    path: "/help",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.8 },
  { path: "/pricing/proof", changeFrequency: "monthly", priority: 0.9 },
  { path: "/for-freelancers", changeFrequency: "monthly", priority: 0.85 },
  {
    path: "/online-notepad",
    changeFrequency: "monthly",
    priority: 0.9,
  },
  {
    path: "/share-notes-online-without-login",
    changeFrequency: "monthly",
    priority: 0.9,
  },
  {
    path: "/online-notepad-with-shareable-link",
    changeFrequency: "monthly",
    priority: 0.85,
  },
  {
    path: "/share-text-between-devices",
    changeFrequency: "monthly",
    priority: 0.85,
  },
  {
    path: "/share-code-snippets-online",
    changeFrequency: "monthly",
    priority: 0.85,
  },
  {
    path: "/about",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    path: "/privacy",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    path: "/terms",
    changeFrequency: "monthly",
    priority: 0.5,
  },
  {
    path: "/contact",
    changeFrequency: "monthly",
    priority: 0.5,
  },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
  const articles: MetadataRoute.Sitemap = getPublishedBlogPosts().map(
    (post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: new Date(`${post.updatedDate || post.date}T00:00:00Z`),
      changeFrequency: "monthly",
      priority: 0.7,
    }),
  );
  return [...staticPages, ...articles];
}
