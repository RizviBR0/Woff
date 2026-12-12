"use client";

import { useRef, type RefObject } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface PublicSearchProps {
  query: string;
  onChange: (value: string) => void;
  label: string;
  controls: string;
  className?: string;
  inputRef?: RefObject<HTMLInputElement>;
}

export function PublicSearch({ query, onChange, label, controls, className, inputRef }: PublicSearchProps) {
  const localRef = useRef<HTMLInputElement>(null);
  const search = inputRef ?? localRef;

  return (
    <div
      role="search"
      className={cn(
        "flex h-12 min-w-0 items-center rounded-xl border bg-card pl-4 focus-within:border-foreground/70 focus-within:ring-1 focus-within:ring-foreground/70",
        className,
      )}
    >
      <Search className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
      <input
        ref={search}
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        aria-controls={controls}
        className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-muted-foreground md:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            search.current?.focus();
          }}
          className="grid h-11 w-11 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
