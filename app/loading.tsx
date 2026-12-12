import { Logo } from "@/components/logo";

export default function Loading() {
  return (
    <div role="status" className="flex min-h-svh items-center justify-center bg-background">
      <div className="motion-safe:animate-pulse">
        <Logo width={96} height={28} />
        <span className="sr-only">Loading Woff…</span>
      </div>
    </div>
  );
}
