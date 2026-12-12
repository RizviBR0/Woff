"use client";

import { useEffect, useState } from "react";
import { PublicDisclosure } from "@/components/public-page-shell";
import { PublicSearch } from "@/components/public-search";

interface Topic {
  id: string;
  title: string;
  paragraphs: string[];
}

export function HelpTopics({ topics }: { topics: Topic[] }) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const words = search.split(/[\s-]+/).filter(Boolean);
  const results = topics.filter(({ title, paragraphs }) => {
    const text = [title, ...paragraphs].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });

  // Articles and account controls link directly to individual help topics.
  useEffect(() => {
    let frame: number;
    function revealTopic() {
      const id = window.location.hash.slice(1);
      if (!topics.some((topic) => topic.id === id)) return;
      setQuery("");
      frame = requestAnimationFrame(() => {
        const topic = document.getElementById(id);
        if (!(topic instanceof HTMLDetailsElement)) return;
        topic.open = true;
        topic.scrollIntoView({ block: "start" });
      });
    }
    revealTopic();
    window.addEventListener("hashchange", revealTopic);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", revealTopic);
    };
  }, [topics]);

  return (
    <section aria-label="Help topics">
      <PublicSearch
        label="Search help topics"
        query={query}
        onChange={setQuery}
        controls="topic-list"
      />
      <p role="status" className="my-5 text-sm text-muted-foreground">
        {!results.length
          ? "No matching topics. Try another search or contact support."
          : `${results.length} ${results.length === 1 ? "topic" : "topics"}${search ? " found" : ""}`}
      </p>
      <div id="topic-list" className="divide-y border-b">
        {results.map(({ id, title, paragraphs }) => (
          <PublicDisclosure key={id} id={id} title={title} open={Boolean(search)}>
            {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </PublicDisclosure>
        ))}
      </div>
    </section>
  );
}
