import { OnlineNotepadClient } from "@/components/online-notepad-client";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Free Online Notepad — No Login Required",
  description:
    "Write and share quick notes alongside files in a Woff room. Free rooms expire after 48 hours. No sign-up required.",
  alternates: {
    canonical: "/online-notepad",
  },
};

export default function Page() {
  return <OnlineNotepadClient />;
}
